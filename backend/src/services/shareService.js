const crypto = require('crypto');
const db = require('../config/db');
const SYSTEM_CONFIG = require('../config/systemConfig');
const supabase = require('../config/supabase');
const { AppError } = require('../middleware/errorHandler');
const { formatBytes } = require('../utils/formatters');
const { logActivity } = require('./activityService');

/**
 * Creates a cryptographically secure expiring share link (exactly 10 minutes).
 */
async function createShareLink(tenantId, userId, fileId) {
  const fileRes = await db.query(
    `SELECT id, original_name, file_type, mime_type
     FROM files
     WHERE id = $1 AND tenant_id = $2`,
    [fileId, tenantId]
  );

  if (fileRes.rows.length === 0) {
    throw new AppError(404, 'FILE_NOT_FOUND', 'File not found in this workspace.');
  }

  const file = fileRes.rows[0];
  const token = crypto.randomBytes(SYSTEM_CONFIG.SHARE_TOKEN_BYTES).toString('hex');
  const expiresAt = new Date(Date.now() + SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MS);

  return db.withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO share_links (tenant_id, file_id, token, created_by, expires_at)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [tenantId, fileId, token, userId, expiresAt]
    );

    const link = rows[0];

    await logActivity(client, {
      tenantId,
      userId,
      action: 'SHARE_CREATE',
      fileId: file.id,
      fileName: file.original_name,
      details: {
        shareLinkId: link.id,
        expiresAt: link.expires_at,
        expiryMinutes: SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MINUTES,
      },
    });

    return {
      id: link.id,
      fileId: link.file_id,
      fileName: file.original_name,
      token: link.token,
      sharePath: `/s/${link.token}`,
      expiresAt: link.expires_at,
      expiryMinutes: SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MINUTES,
      createdAt: link.created_at,
    };
  });
}

/**
 * Lists all share links created in this tenant (strictly tenant-isolated).
 */
async function listTenantShareLinks(tenantId) {
  const { rows } = await db.query(
    `SELECT
       sl.*,
       f.original_name,
       f.file_type,
       cv.size_bytes,
       u.full_name AS created_by_name
     FROM share_links sl
     INNER JOIN files f ON f.id = sl.file_id
     LEFT JOIN file_versions cv ON cv.id = f.current_version_id
     LEFT JOIN users u ON u.id = sl.created_by
     WHERE sl.tenant_id = $1
     ORDER BY sl.created_at DESC`,
    [tenantId]
  );

  const now = Date.now();
  return rows.map((r) => {
    const isExpired = new Date(r.expires_at).getTime() <= now;
    const isRevoked = Boolean(r.revoked_at);
    return {
      id: r.id,
      fileId: r.file_id,
      fileName: r.original_name,
      fileType: r.file_type,
      sizeBytes: Number(r.size_bytes || 0),
      sizeFormatted: formatBytes(r.size_bytes || 0),
      token: r.token,
      sharePath: `/s/${r.token}`,
      createdByName: r.created_by_name,
      expiresAt: r.expires_at,
      revokedAt: r.revoked_at,
      downloadCount: r.download_count,
      lastAccessedAt: r.last_accessed_at,
      createdAt: r.created_at,
      status: isRevoked ? 'revoked' : isExpired ? 'expired' : 'active',
    };
  });
}

async function revokeShareLink(tenantId, userId, shareLinkId) {
  return db.withTransaction(async (client) => {
    const { rows } = await client.query(
      `UPDATE share_links sl
       SET revoked_at = NOW()
       FROM files f
       WHERE sl.id = $1
         AND sl.tenant_id = $2
         AND sl.revoked_at IS NULL
         AND f.id = sl.file_id
       RETURNING sl.id, sl.file_id, f.original_name`,
      [shareLinkId, tenantId]
    );

    if (rows.length === 0) {
      throw new AppError(404, 'SHARE_LINK_NOT_FOUND', 'Active share link not found.');
    }

    await logActivity(client, {
      tenantId,
      userId,
      action: 'SHARE_REVOKE',
      fileId: rows[0].file_id,
      fileName: rows[0].original_name,
      details: { shareLinkId },
    });

    return { revoked: true };
  });
}

/**
 * Validates token & expiry on the backend, streams file bytes from private Supabase Storage
 * without exposing private storage URLs, and logs the share download.
 */
async function resolveAndDownloadShareToken(token) {
  if (!token || !/^[a-f0-9]{32,128}$/i.test(token)) {
    throw new AppError(404, 'INVALID_SHARE_TOKEN', 'Share link is invalid or malformed.');
  }

  const { rows } = await db.query(
    `SELECT
       sl.*,
       f.original_name,
       f.mime_type,
       f.file_type,
       fv.storage_path,
       fv.size_bytes,
       fv.version_number
     FROM share_links sl
     INNER JOIN files f ON f.id = sl.file_id
     INNER JOIN file_versions fv ON fv.id = f.current_version_id
     WHERE sl.token = $1`,
    [token]
  );

  if (rows.length === 0) {
    throw new AppError(404, 'SHARE_LINK_NOT_FOUND', 'Share link does not exist or file was deleted.');
  }

  const link = rows[0];

  if (link.revoked_at) {
    throw new AppError(403, 'SHARE_LINK_REVOKED', 'This share link has been revoked by its owner.');
  }

  if (new Date(link.expires_at).getTime() <= Date.now()) {
    throw new AppError(
      410,
      'SHARE_LINK_EXPIRED',
      `This share link has expired. Share links are only valid for ${SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MINUTES} minutes.`
    );
  }

  const buffer = await supabase.downloadObject(link.storage_path);

  await db.withTransaction(async (client) => {
    await client.query(
      `UPDATE share_links
       SET download_count = download_count + 1, last_accessed_at = NOW()
       WHERE id = $1`,
      [link.id]
    );

    await logActivity(client, {
      tenantId: link.tenant_id,
      userId: null,
      action: 'SHARE_DOWNLOAD',
      fileId: link.file_id,
      fileName: link.original_name,
      details: {
        shareLinkId: link.id,
        versionNumber: link.version_number,
      },
    });
  });

  return {
    buffer,
    filename: link.original_name,
    mimeType: link.mime_type,
    sizeBytes: Number(link.size_bytes),
  };
}

/**
 * Returns metadata (never storage path) for a share token so a browser UI can show status/countdown.
 */
async function getShareTokenInfo(token) {
  if (!token || !/^[a-f0-9]{32,128}$/i.test(token)) {
    throw new AppError(404, 'INVALID_SHARE_TOKEN', 'Share link is invalid.');
  }

  const { rows } = await db.query(
    `SELECT
       sl.id,
       sl.expires_at,
       sl.revoked_at,
       sl.download_count,
       sl.created_at,
       f.original_name,
       f.file_type,
       fv.size_bytes,
       t.name AS workspace_name
     FROM share_links sl
     INNER JOIN files f ON f.id = sl.file_id
     INNER JOIN tenants t ON t.id = sl.tenant_id
     LEFT JOIN file_versions fv ON fv.id = f.current_version_id
     WHERE sl.token = $1`,
    [token]
  );

  if (rows.length === 0) {
    throw new AppError(404, 'SHARE_LINK_NOT_FOUND', 'Share link not found.');
  }

  const r = rows[0];
  if (r.revoked_at) {
    throw new AppError(403, 'SHARE_LINK_REVOKED', 'This share link has been revoked.');
  }
  if (new Date(r.expires_at).getTime() <= Date.now()) {
    throw new AppError(
      410,
      'SHARE_LINK_EXPIRED',
      `This share link has expired after ${SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MINUTES} minutes.`
    );
  }

  return {
    fileName: r.original_name,
    fileType: r.file_type,
    sizeBytes: Number(r.size_bytes || 0),
    sizeFormatted: formatBytes(r.size_bytes || 0),
    workspaceName: r.workspace_name,
    expiresAt: r.expires_at,
    downloadCount: r.download_count,
    createdAt: r.created_at,
  };
}

module.exports = {
  createShareLink,
  listTenantShareLinks,
  revokeShareLink,
  resolveAndDownloadShareToken,
  getShareTokenInfo,
};
