const crypto = require('crypto');
const db = require('../config/db');
const SYSTEM_CONFIG = require('../config/systemConfig');
const supabase = require('../config/supabase');
const { AppError } = require('../middleware/errorHandler');
const { validateUploadedFile } = require('../utils/fileValidator');
const { formatBytes, sanitizeFilename } = require('../utils/formatters');
const { logActivity } = require('./activityService');
const { analyzeDocument } = require('./aiService');
const { computeTenantUsage } = require('./tenantService');

/**
 * Checks whether any remaining file_versions in the tenant still reference each storage_path,
 * and deletes unreferenced objects from Supabase Storage.
 */
async function cleanupUnreferencedStoragePaths(tenantId, candidatePaths) {
  const uniquePaths = [...new Set((candidatePaths || []).filter(Boolean))];
  if (uniquePaths.length === 0) return;

  const { rows } = await db.query(
    `SELECT DISTINCT storage_path
     FROM file_versions
     WHERE tenant_id = $1 AND storage_path = ANY($2::text[])`,
    [tenantId, uniquePaths]
  );

  const stillReferenced = new Set(rows.map((r) => r.storage_path));
  const toDelete = uniquePaths.filter((p) => !stillReferenced.has(p));

  if (toDelete.length > 0) {
    try {
      await supabase.deleteObjects(toDelete);
    } catch (err) {
      console.error('Supabase Storage cleanup warning:', err.message);
    }
  }
}

/**
 * Computes projected tenant storage usage if `prunedVersionIds` are removed
 * and a new version with `(newHash, newSizeBytes)` is added.
 */
async function computeProjectedUsageBytes(
  client,
  tenantId,
  deduplicationEnabled,
  prunedVersionIds,
  newHash,
  newSizeBytes
) {
  const { rows } = await client.query(
    `SELECT id, sha256_hash, size_bytes
     FROM file_versions
     WHERE tenant_id = $1`,
    [tenantId]
  );

  const prunedSet = new Set(prunedVersionIds || []);
  const surviving = rows.filter((r) => !prunedSet.has(r.id));

  if (deduplicationEnabled) {
    const hashSizes = new Map();
    for (const r of surviving) {
      if (!hashSizes.has(r.sha256_hash)) {
        hashSizes.set(r.sha256_hash, Number(r.size_bytes));
      }
    }
    if (!hashSizes.has(newHash)) {
      hashSizes.set(newHash, Number(newSizeBytes));
    }
    let total = 0;
    for (const sz of hashSizes.values()) total += sz;
    return total;
  }

  let total = 0;
  for (const r of surviving) {
    total += Number(r.size_bytes);
  }
  return total + Number(newSizeBytes);
}

/**
 * Uploads a file or creates a new version if the filename already exists in the tenant.
 * Enforces allowed formats, 15 MB tenant quota, max 3 versions, and optional SHA-256 deduplication.
 */
async function uploadFile(tenantId, userId, file) {
  const validation = validateUploadedFile(file);
  if (!validation.valid) {
    throw new AppError(
      400,
      validation.code || 'UNSUPPORTED_FILE_FORMAT',
      validation.error,
      { allowedFormats: SYSTEM_CONFIG.ALLOWED_FORMATS }
    );
  }

  const originalName = sanitizeFilename(file.originalname);
  const requestedBytes = file.buffer.length;
  const sha256Hash = crypto.createHash('sha256').update(file.buffer).digest('hex');

  // Optional AI tagging & summary (non-blocking heuristic + optional Hugging Face)
  const aiMeta = await analyzeDocument({
    filename: originalName,
    fileType: validation.fileType,
    buffer: file.buffer,
  });

  let newlyUploadedStoragePath = null;
  let candidateCleanupPaths = [];

  try {
    const result = await db.withTransaction(async (client) => {
      // Lock tenant row to prevent concurrent uploads from racing past the 15 MB quota
      const tenantRes = await client.query(
        'SELECT id, storage_quota_bytes, deduplication_enabled FROM tenants WHERE id = $1 FOR UPDATE',
        [tenantId]
      );
      if (tenantRes.rows.length === 0) {
        throw new AppError(404, 'TENANT_NOT_FOUND', 'Workspace not found.');
      }

      const tenantRow = tenantRes.rows[0];
      const quotaBytes = Number(tenantRow.storage_quota_bytes);
      const deduplicationEnabled = Boolean(tenantRow.deduplication_enabled);

      const currentUsage = await computeTenantUsage(client, tenantId, deduplicationEnabled);

      // Check if filename already exists in this tenant
      const existingFileRes = await client.query(
        `SELECT * FROM files
         WHERE tenant_id = $1 AND original_name = $2
         FOR UPDATE`,
        [tenantId, originalName]
      );

      let existingFile = existingFileRes.rows[0] || null;
      let existingVersions = [];
      let prunedVersions = [];

      if (existingFile) {
        const verRes = await client.query(
          `SELECT * FROM file_versions
           WHERE file_id = $1
           ORDER BY version_number ASC`,
          [existingFile.id]
        );
        existingVersions = verRes.rows;

        if (existingVersions.length >= SYSTEM_CONFIG.MAX_VERSIONS_PER_FILE) {
          const pruneCount = existingVersions.length - (SYSTEM_CONFIG.MAX_VERSIONS_PER_FILE - 1);
          prunedVersions = existingVersions.slice(0, pruneCount);
        }
      }

      const prunedIds = prunedVersions.map((v) => v.id);
      const projectedUsedBytes = await computeProjectedUsageBytes(
        client,
        tenantId,
        deduplicationEnabled,
        prunedIds,
        sha256Hash,
        requestedBytes
      );

      if (projectedUsedBytes > quotaBytes) {
        const usedBytes = currentUsage.usedBytes;
        const remainingBytes = Math.max(0, quotaBytes - usedBytes);
        throw new AppError(
          413,
          'STORAGE_QUOTA_EXCEEDED',
          `Storage quota exceeded. Used: ${formatBytes(usedBytes)}, Requested: ${formatBytes(
            requestedBytes
          )}, Remaining: ${formatBytes(remainingBytes)} (Limit: ${formatBytes(quotaBytes)}).`,
          {
            usedBytes,
            requestedBytes,
            remainingBytes,
            quotaBytes,
            usedFormatted: formatBytes(usedBytes),
            requestedFormatted: formatBytes(requestedBytes),
            remainingFormatted: formatBytes(remainingBytes),
            quotaFormatted: formatBytes(quotaBytes),
          }
        );
      }

      // Check tenant-scoped SHA-256 deduplication against surviving versions
      let storagePath = null;
      let deduplicated = false;

      if (deduplicationEnabled) {
        const survivingDupRes = await client.query(
          `SELECT storage_path
           FROM file_versions
           WHERE tenant_id = $1
             AND sha256_hash = $2
             AND NOT (id = ANY($3::uuid[]))
           LIMIT 1`,
          [tenantId, sha256Hash, prunedIds]
        );

        if (survivingDupRes.rows.length > 0) {
          storagePath = survivingDupRes.rows[0].storage_path;
          deduplicated = true;
        }
      }

      if (!storagePath) {
        const objectKey = `tenants/${tenantId}/${crypto.randomUUID()}-${originalName.replace(
          /[^a-zA-Z0-9._-]/g,
          '_'
        )}`;
        await supabase.uploadObject(objectKey, file.buffer, validation.mimeType);
        storagePath = objectKey;
        newlyUploadedStoragePath = objectKey;
      }

      let fileRecord = existingFile;
      let nextVersionNumber = 1;
      let isNewVersion = false;

      if (!fileRecord) {
        const insertFileRes = await client.query(
          `INSERT INTO files (
             tenant_id, original_name, file_type, mime_type,
             current_version_number, created_by, ai_summary, ai_tags
           )
           VALUES ($1, $2, $3, $4, 1, $5, $6, $7)
           RETURNING *`,
          [
            tenantId,
            originalName,
            validation.fileType,
            validation.mimeType,
            userId,
            aiMeta.summary,
            aiMeta.tags,
          ]
        );
        fileRecord = insertFileRes.rows[0];
      } else {
        isNewVersion = true;
        nextVersionNumber = fileRecord.current_version_number + 1;
      }

      const insertVerRes = await client.query(
        `INSERT INTO file_versions (
           file_id, tenant_id, version_number, size_bytes, sha256_hash, storage_path, uploaded_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          fileRecord.id,
          tenantId,
          nextVersionNumber,
          requestedBytes,
          sha256Hash,
          storagePath,
          userId,
        ]
      );
      const newVersion = insertVerRes.rows[0];

      // Update parent file pointer and AI metadata
      const updatedFileRes = await client.query(
        `UPDATE files
         SET current_version_id = $1,
             current_version_number = $2,
             file_type = $3,
             mime_type = $4,
             ai_summary = $5,
             ai_tags = $6,
             updated_at = NOW()
         WHERE id = $7
         RETURNING *`,
        [
          newVersion.id,
          nextVersionNumber,
          validation.fileType,
          validation.mimeType,
          aiMeta.summary,
          aiMeta.tags,
          fileRecord.id,
        ]
      );
      fileRecord = updatedFileRes.rows[0];

      // Automatically delete older versions beyond the latest 3
      if (prunedVersions.length > 0) {
        candidateCleanupPaths = prunedVersions.map((v) => v.storage_path);
        await client.query(`DELETE FROM file_versions WHERE id = ANY($1::uuid[])`, [prunedIds]);
      }

      await logActivity(client, {
        tenantId,
        userId,
        action: isNewVersion ? 'VERSION_UPLOAD' : 'UPLOAD',
        fileId: fileRecord.id,
        fileName: fileRecord.original_name,
        details: {
          versionNumber: nextVersionNumber,
          sizeBytes: requestedBytes,
          fileType: validation.fileType,
          sha256Hash,
          deduplicated,
          prunedVersionsCount: prunedVersions.length,
        },
      });

      const updatedUsage = await computeTenantUsage(client, tenantId, deduplicationEnabled);

      return {
        file: {
          id: fileRecord.id,
          tenantId: fileRecord.tenant_id,
          originalName: fileRecord.original_name,
          fileType: fileRecord.file_type,
          mimeType: fileRecord.mime_type,
          currentVersionNumber: fileRecord.current_version_number,
          currentVersionId: fileRecord.current_version_id,
          sizeBytes: Number(newVersion.size_bytes),
          sizeFormatted: formatBytes(newVersion.size_bytes),
          sha256Hash: newVersion.sha256_hash,
          aiSummary: fileRecord.ai_summary,
          aiTags: fileRecord.ai_tags || [],
          createdAt: fileRecord.created_at,
          updatedAt: fileRecord.updated_at,
        },
        version: {
          id: newVersion.id,
          versionNumber: newVersion.version_number,
          sizeBytes: Number(newVersion.size_bytes),
          sha256Hash: newVersion.sha256_hash,
          createdAt: newVersion.created_at,
        },
        deduplicated,
        prunedVersionsCount: prunedVersions.length,
        usage: {
          usedBytes: updatedUsage.usedBytes,
          quotaBytes,
          remainingBytes: Math.max(0, quotaBytes - updatedUsage.usedBytes),
        },
      };
    });

    // Clean up pruned objects from Supabase Storage after DB transaction commits
    if (candidateCleanupPaths.length > 0) {
      await cleanupUnreferencedStoragePaths(tenantId, candidateCleanupPaths);
    }

    return result;
  } catch (err) {
    // Rollback newly uploaded object if DB transaction failed
    if (newlyUploadedStoragePath) {
      try {
        await supabase.deleteObjects([newlyUploadedStoragePath]);
      } catch (cleanupErr) {
        console.error('Failed to clean up rolled-back Supabase object:', cleanupErr.message);
      }
    }
    throw err;
  }
}

/**
 * Lists files strictly belonging to the verified tenant with search, filter, and sort.
 */
async function listFiles(tenantId, { search, type, sortBy = 'date', sortOrder = 'desc' } = {}) {
  const conditions = ['f.tenant_id = $1'];
  const params = [tenantId];

  if (type && type !== 'ALL') {
    const normalizedType = String(type).toUpperCase();
    if (SYSTEM_CONFIG.ALLOWED_FORMATS.includes(normalizedType)) {
      params.push(normalizedType);
      conditions.push(`f.file_type = $${params.length}`);
    }
  }

  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    conditions.push(`f.original_name ILIKE $${params.length}`);
  }

  const orderDir = String(sortOrder).toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  let orderClause = `f.updated_at ${orderDir}`;
  if (sortBy === 'name') {
    orderClause = `LOWER(f.original_name) ${orderDir}`;
  } else if (sortBy === 'size') {
    orderClause = `COALESCE(cv.size_bytes, 0) ${orderDir}`;
  }

  const { rows } = await db.query(
    `SELECT
       f.*,
       cv.size_bytes,
       cv.sha256_hash,
       cv.created_at AS version_uploaded_at,
       u.full_name AS uploader_name,
       u.email AS uploader_email,
       (SELECT COUNT(*)::int FROM file_versions fv2 WHERE fv2.file_id = f.id) AS version_count
     FROM files f
     LEFT JOIN file_versions cv ON cv.id = f.current_version_id
     LEFT JOIN users u ON u.id = COALESCE(cv.uploaded_by, f.created_by)
     WHERE ${conditions.join(' AND ')}
     ORDER BY ${orderClause}`,
    params
  );

  return rows.map((r) => ({
    id: r.id,
    tenantId: r.tenant_id,
    originalName: r.original_name,
    fileType: r.file_type,
    mimeType: r.mime_type,
    currentVersionId: r.current_version_id,
    currentVersionNumber: r.current_version_number,
    versionCount: r.version_count,
    sizeBytes: Number(r.size_bytes || 0),
    sizeFormatted: formatBytes(r.size_bytes || 0),
    sha256Hash: r.sha256_hash,
    uploaderName: r.uploader_name,
    uploaderEmail: r.uploader_email,
    aiSummary: r.ai_summary,
    aiTags: r.ai_tags || [],
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

async function getFileDetails(tenantId, fileId) {
  const { rows } = await db.query(
    `SELECT
       f.*,
       cv.size_bytes,
       cv.sha256_hash,
       cv.storage_path,
       u.full_name AS uploader_name,
       u.email AS uploader_email
     FROM files f
     LEFT JOIN file_versions cv ON cv.id = f.current_version_id
     LEFT JOIN users u ON u.id = COALESCE(cv.uploaded_by, f.created_by)
     WHERE f.id = $1 AND f.tenant_id = $2`,
    [fileId, tenantId]
  );

  if (rows.length === 0) {
    throw new AppError(404, 'FILE_NOT_FOUND', 'File not found in this workspace.');
  }

  const r = rows[0];
  return {
    id: r.id,
    tenantId: r.tenant_id,
    originalName: r.original_name,
    fileType: r.file_type,
    mimeType: r.mime_type,
    currentVersionId: r.current_version_id,
    currentVersionNumber: r.current_version_number,
    sizeBytes: Number(r.size_bytes || 0),
    sizeFormatted: formatBytes(r.size_bytes || 0),
    sha256Hash: r.sha256_hash,
    uploaderName: r.uploader_name,
    uploaderEmail: r.uploader_email,
    aiSummary: r.ai_summary,
    aiTags: r.ai_tags || [],
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/**
 * Fetches file content from Supabase Storage and records download activity (unless preview-only).
 */
async function downloadFileContent(tenantId, userId, fileId, { versionId = null, isPreview = false } = {}) {
  let queryText = `
    SELECT
      f.id AS file_id,
      f.original_name,
      f.mime_type,
      f.file_type,
      fv.id AS version_id,
      fv.version_number,
      fv.size_bytes,
      fv.storage_path
    FROM files f
    INNER JOIN file_versions fv ON fv.file_id = f.id
    WHERE f.id = $1 AND f.tenant_id = $2
  `;
  const params = [fileId, tenantId];

  if (versionId) {
    params.push(versionId);
    queryText += ` AND fv.id = $3`;
  } else {
    queryText += ` AND fv.id = f.current_version_id`;
  }

  const { rows } = await db.query(queryText, params);
  if (rows.length === 0) {
    throw new AppError(404, 'FILE_NOT_FOUND', 'File or requested version not found in this workspace.');
  }

  const record = rows[0];
  const buffer = await supabase.downloadObject(record.storage_path);

  if (!isPreview) {
    await logActivity(null, {
      tenantId,
      userId,
      action: 'DOWNLOAD',
      fileId: record.file_id,
      fileName: record.original_name,
      details: { versionNumber: record.version_number },
    });
  }

  return {
    buffer,
    filename: record.original_name,
    mimeType: record.mime_type,
    fileType: record.file_type,
    versionNumber: record.version_number,
    sizeBytes: Number(record.size_bytes),
  };
}

async function listFileVersions(tenantId, fileId) {
  const fileCheck = await db.query(
    'SELECT id, original_name, file_type, current_version_id, current_version_number FROM files WHERE id = $1 AND tenant_id = $2',
    [fileId, tenantId]
  );

  if (fileCheck.rows.length === 0) {
    throw new AppError(404, 'FILE_NOT_FOUND', 'File not found in this workspace.');
  }

  const file = fileCheck.rows[0];
  const { rows } = await db.query(
    `SELECT
       fv.*,
       u.full_name AS uploader_name,
       u.email AS uploader_email
     FROM file_versions fv
     LEFT JOIN users u ON u.id = fv.uploaded_by
     WHERE fv.file_id = $1 AND fv.tenant_id = $2
     ORDER BY fv.version_number DESC`,
    [fileId, tenantId]
  );

  return {
    file: {
      id: file.id,
      originalName: file.original_name,
      fileType: file.file_type,
      currentVersionId: file.current_version_id,
      currentVersionNumber: file.current_version_number,
    },
    versions: rows.map((v) => ({
      id: v.id,
      fileId: v.file_id,
      versionNumber: v.version_number,
      sizeBytes: Number(v.size_bytes),
      sizeFormatted: formatBytes(v.size_bytes),
      sha256Hash: v.sha256_hash,
      isCurrent: v.id === file.current_version_id,
      isRestored: v.is_restored,
      restoredFromVersion: v.restored_from_version,
      uploaderName: v.uploader_name,
      uploaderEmail: v.uploader_email,
      createdAt: v.created_at,
    })),
  };
}

async function restoreVersion(tenantId, userId, fileId, versionId) {
  let candidateCleanupPaths = [];

  const result = await db.withTransaction(async (client) => {
    const tenantRes = await client.query(
      'SELECT id, storage_quota_bytes, deduplication_enabled FROM tenants WHERE id = $1 FOR UPDATE',
      [tenantId]
    );
    const tenantRow = tenantRes.rows[0];
    const quotaBytes = Number(tenantRow.storage_quota_bytes);
    const deduplicationEnabled = Boolean(tenantRow.deduplication_enabled);

    const fileRes = await client.query(
      'SELECT * FROM files WHERE id = $1 AND tenant_id = $2 FOR UPDATE',
      [fileId, tenantId]
    );
    if (fileRes.rows.length === 0) {
      throw new AppError(404, 'FILE_NOT_FOUND', 'File not found in this workspace.');
    }
    const file = fileRes.rows[0];

    const targetRes = await client.query(
      'SELECT * FROM file_versions WHERE id = $1 AND file_id = $2 AND tenant_id = $3',
      [versionId, fileId, tenantId]
    );
    if (targetRes.rows.length === 0) {
      throw new AppError(404, 'VERSION_NOT_FOUND', 'Requested file version not found.');
    }
    const targetVersion = targetRes.rows[0];

    const existingVerRes = await client.query(
      'SELECT * FROM file_versions WHERE file_id = $1 ORDER BY version_number ASC',
      [fileId]
    );
    const existingVersions = existingVerRes.rows;

    let prunedVersions = [];
    if (existingVersions.length >= SYSTEM_CONFIG.MAX_VERSIONS_PER_FILE) {
      const pruneCount = existingVersions.length - (SYSTEM_CONFIG.MAX_VERSIONS_PER_FILE - 1);
      prunedVersions = existingVersions.slice(0, pruneCount);
    }

    const prunedIds = prunedVersions.map((v) => v.id);
    const currentUsage = await computeTenantUsage(client, tenantId, deduplicationEnabled);
    const projectedUsedBytes = await computeProjectedUsageBytes(
      client,
      tenantId,
      deduplicationEnabled,
      prunedIds,
      targetVersion.sha256_hash,
      Number(targetVersion.size_bytes)
    );

    if (projectedUsedBytes > quotaBytes) {
      const usedBytes = currentUsage.usedBytes;
      const requestedBytes = Number(targetVersion.size_bytes);
      const remainingBytes = Math.max(0, quotaBytes - usedBytes);
      throw new AppError(
        413,
        'STORAGE_QUOTA_EXCEEDED',
        `Cannot restore version: storage quota exceeded. Used: ${formatBytes(
          usedBytes
        )}, Requested: ${formatBytes(requestedBytes)}, Remaining: ${formatBytes(remainingBytes)}.`,
        {
          usedBytes,
          requestedBytes,
          remainingBytes,
          quotaBytes,
        }
      );
    }

    const nextVersionNumber = file.current_version_number + 1;
    const insertedRes = await client.query(
      `INSERT INTO file_versions (
         file_id, tenant_id, version_number, size_bytes, sha256_hash,
         storage_path, uploaded_by, is_restored, restored_from_version
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE, $8)
       RETURNING *`,
      [
        file.id,
        tenantId,
        nextVersionNumber,
        targetVersion.size_bytes,
        targetVersion.sha256_hash,
        targetVersion.storage_path,
        userId,
        targetVersion.version_number,
      ]
    );
    const restoredVersion = insertedRes.rows[0];

    await client.query(
      `UPDATE files
       SET current_version_id = $1, current_version_number = $2, updated_at = NOW()
       WHERE id = $3`,
      [restoredVersion.id, nextVersionNumber, file.id]
    );

    if (prunedVersions.length > 0) {
      candidateCleanupPaths = prunedVersions.map((v) => v.storage_path);
      await client.query('DELETE FROM file_versions WHERE id = ANY($1::uuid[])', [prunedIds]);
    }

    await logActivity(client, {
      tenantId,
      userId,
      action: 'RESTORE',
      fileId: file.id,
      fileName: file.original_name,
      details: {
        restoredFromVersion: targetVersion.version_number,
        newVersionNumber: nextVersionNumber,
      },
    });

    return {
      restoredVersion: {
        id: restoredVersion.id,
        versionNumber: restoredVersion.version_number,
        restoredFromVersion: targetVersion.version_number,
        sizeBytes: Number(restoredVersion.size_bytes),
        createdAt: restoredVersion.created_at,
      },
    };
  });

  if (candidateCleanupPaths.length > 0) {
    await cleanupUnreferencedStoragePaths(tenantId, candidateCleanupPaths);
  }

  return result;
}

async function deleteFile(tenantId, userId, fileId) {
  let candidatePaths = [];

  const result = await db.withTransaction(async (client) => {
    await client.query('SELECT id FROM tenants WHERE id = $1 FOR UPDATE', [tenantId]);

    const fileRes = await client.query(
      'SELECT * FROM files WHERE id = $1 AND tenant_id = $2 FOR UPDATE',
      [fileId, tenantId]
    );
    if (fileRes.rows.length === 0) {
      throw new AppError(404, 'FILE_NOT_FOUND', 'File not found in this workspace.');
    }
    const file = fileRes.rows[0];

    const verRes = await client.query(
      'SELECT storage_path, size_bytes FROM file_versions WHERE file_id = $1',
      [fileId]
    );
    candidatePaths = verRes.rows.map((r) => r.storage_path);
    const totalReleasedVersions = verRes.rows.length;

    await logActivity(client, {
      tenantId,
      userId,
      action: 'DELETE',
      fileId: null,
      fileName: file.original_name,
      details: {
        deletedFileId: file.id,
        versionsDeleted: totalReleasedVersions,
      },
    });

    await client.query('DELETE FROM files WHERE id = $1 AND tenant_id = $2', [fileId, tenantId]);

    return {
      deleted: true,
      fileName: file.original_name,
      versionsDeleted: totalReleasedVersions,
    };
  });

  if (candidatePaths.length > 0) {
    await cleanupUnreferencedStoragePaths(tenantId, candidatePaths);
  }

  return result;
}

module.exports = {
  uploadFile,
  listFiles,
  getFileDetails,
  downloadFileContent,
  listFileVersions,
  restoreVersion,
  deleteFile,
};
