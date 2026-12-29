const crypto = require('crypto');
const db = require('../config/db');
const SYSTEM_CONFIG = require('../config/systemConfig');
const { AppError } = require('../middleware/errorHandler');
const { slugify, formatBytes } = require('../utils/formatters');
const { logActivity } = require('./activityService');

async function listUserTenants(userId) {
  const { rows } = await db.query(
    `SELECT
       t.id,
       t.name,
       t.slug,
       t.description,
       t.department_or_club,
       t.storage_quota_bytes,
       t.deduplication_enabled,
       t.created_at,
       tm.role,
       tm.joined_at
     FROM tenant_members tm
     INNER JOIN tenants t ON t.id = tm.tenant_id
     WHERE tm.user_id = $1
     ORDER BY tm.joined_at ASC`,
    [userId]
  );

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    description: r.description,
    departmentOrClub: r.department_or_club,
    storageQuotaBytes: Number(r.storage_quota_bytes),
    deduplicationEnabled: Boolean(r.deduplication_enabled),
    role: r.role,
    joinedAt: r.joined_at,
    createdAt: r.created_at,
  }));
}

async function createTenant(userId, { name, description, departmentOrClub }) {
  const cleanName = String(name || '').trim();
  if (cleanName.length < 2 || cleanName.length > 120) {
    throw new AppError(400, 'INVALID_TENANT_NAME', 'Workspace name must be 2 to 120 characters.');
  }

  const baseSlug = slugify(cleanName) || 'workspace';
  const slug = `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`;

  return db.withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO tenants (name, slug, description, department_or_club, storage_quota_bytes, deduplication_enabled, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        cleanName,
        slug,
        description ? String(description).trim() : null,
        departmentOrClub ? String(departmentOrClub).trim() : cleanName,
        SYSTEM_CONFIG.TENANT_QUOTA_BYTES,
        SYSTEM_CONFIG.DEFAULT_DEDUPLICATION_ENABLED,
        userId,
      ]
    );

    const tenant = rows[0];

    await client.query(
      `INSERT INTO tenant_members (tenant_id, user_id, role)
       VALUES ($1, $2, 'owner')`,
      [tenant.id, userId]
    );

    return {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      description: tenant.description,
      departmentOrClub: tenant.department_or_club,
      storageQuotaBytes: Number(tenant.storage_quota_bytes),
      deduplicationEnabled: Boolean(tenant.deduplication_enabled),
      role: 'owner',
      createdAt: tenant.created_at,
    };
  });
}

async function generateUniqueInviteCode(client) {
  for (let i = 0; i < 5; i += 1) {
    const part1 = crypto.randomBytes(2).toString('hex').toUpperCase();
    const part2 = crypto.randomBytes(2).toString('hex').toUpperCase();
    const code = `${SYSTEM_CONFIG.INVITE_CODE_PREFIX}-${part1}-${part2}`;
    const check = await client.query('SELECT id FROM invitations WHERE code = $1', [code]);
    if (check.rows.length === 0) return code;
  }
  throw new AppError(500, 'INVITE_GENERATION_FAILED', 'Could not generate a unique invite code.');
}

async function createInvitation(tenantId, userId, { maxUses = null, expiresInHours = 72 } = {}) {
  const parsedMaxUses =
    maxUses !== null && maxUses !== '' && maxUses !== undefined ? Number(maxUses) : null;
  if (parsedMaxUses !== null && (!Number.isInteger(parsedMaxUses) || parsedMaxUses < 1)) {
    throw new AppError(400, 'INVALID_MAX_USES', 'Max uses must be a positive integer.');
  }

  let expiresAt = null;
  if (expiresInHours !== null && expiresInHours !== '' && expiresInHours !== undefined) {
    const hours = Number(expiresInHours);
    if (!Number.isFinite(hours) || hours <= 0) {
      throw new AppError(400, 'INVALID_EXPIRY', 'Expiration hours must be a positive number.');
    }
    expiresAt = new Date(Date.now() + hours * 3600 * 1000);
  }

  return db.withTransaction(async (client) => {
    const code = await generateUniqueInviteCode(client);
    const { rows } = await client.query(
      `INSERT INTO invitations (tenant_id, code, created_by, max_uses, expires_at)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [tenantId, code, userId, parsedMaxUses, expiresAt]
    );

    await logActivity(client, {
      tenantId,
      userId,
      action: 'INVITE_CREATE',
      details: { code, maxUses: parsedMaxUses, expiresAt },
    });

    const inv = rows[0];
    return {
      id: inv.id,
      tenantId: inv.tenant_id,
      code: inv.code,
      maxUses: inv.max_uses,
      useCount: inv.use_count,
      expiresAt: inv.expires_at,
      revokedAt: inv.revoked_at,
      createdAt: inv.created_at,
    };
  });
}

async function listInvitations(tenantId) {
  const { rows } = await db.query(
    `SELECT
       i.*,
       u.full_name AS created_by_name
     FROM invitations i
     INNER JOIN users u ON u.id = i.created_by
     WHERE i.tenant_id = $1
     ORDER BY i.created_at DESC`,
    [tenantId]
  );

  return rows.map((inv) => ({
    id: inv.id,
    tenantId: inv.tenant_id,
    code: inv.code,
    maxUses: inv.max_uses,
    useCount: inv.use_count,
    expiresAt: inv.expires_at,
    revokedAt: inv.revoked_at,
    createdByName: inv.created_by_name,
    createdAt: inv.created_at,
  }));
}

async function revokeInvitation(tenantId, inviteId) {
  const { rows } = await db.query(
    `UPDATE invitations
     SET revoked_at = NOW()
     WHERE id = $1 AND tenant_id = $2 AND revoked_at IS NULL
     RETURNING id`,
    [inviteId, tenantId]
  );

  if (rows.length === 0) {
    throw new AppError(404, 'INVITE_NOT_FOUND', 'Active invitation not found in this workspace.');
  }

  return { revoked: true };
}

async function joinByInviteCode(userId, inviteCode) {
  const normalizedCode = String(inviteCode || '').trim().toUpperCase();
  if (!normalizedCode) {
    throw new AppError(400, 'INVITE_CODE_REQUIRED', 'Invite code is required.');
  }

  return db.withTransaction(async (client) => {
    const invRes = await client.query(
      `SELECT i.*, t.name AS tenant_name, t.slug AS tenant_slug, t.department_or_club
       FROM invitations i
       INNER JOIN tenants t ON t.id = i.tenant_id
       WHERE i.code = $1
       FOR UPDATE OF i`,
      [normalizedCode]
    );

    if (invRes.rows.length === 0) {
      throw new AppError(404, 'INVALID_INVITE_CODE', 'Invite code not found.');
    }

    const inv = invRes.rows[0];
    if (inv.revoked_at) {
      throw new AppError(403, 'INVITE_REVOKED', 'This invite code has been revoked.');
    }
    if (inv.expires_at && new Date(inv.expires_at) < new Date()) {
      throw new AppError(410, 'INVITE_EXPIRED', 'This invite code has expired.');
    }
    if (inv.max_uses !== null && inv.use_count >= inv.max_uses) {
      throw new AppError(403, 'INVITE_EXHAUSTED', 'This invite code has reached its maximum uses.');
    }

    const existingMember = await client.query(
      'SELECT id FROM tenant_members WHERE tenant_id = $1 AND user_id = $2',
      [inv.tenant_id, userId]
    );
    if (existingMember.rows.length > 0) {
      throw new AppError(409, 'ALREADY_MEMBER', 'You are already a member of this workspace.');
    }

    await client.query(
      `INSERT INTO tenant_members (tenant_id, user_id, role)
       VALUES ($1, $2, 'member')`,
      [inv.tenant_id, userId]
    );

    await client.query('UPDATE invitations SET use_count = use_count + 1 WHERE id = $1', [inv.id]);

    await logActivity(client, {
      tenantId: inv.tenant_id,
      userId,
      action: 'MEMBER_JOIN',
      details: { inviteCode: normalizedCode },
    });

    return {
      tenant: {
        id: inv.tenant_id,
        name: inv.tenant_name,
        slug: inv.tenant_slug,
        departmentOrClub: inv.department_or_club,
        role: 'member',
      },
    };
  });
}

async function listMembers(tenantId) {
  const { rows } = await db.query(
    `SELECT
       tm.id,
       tm.user_id,
       tm.role,
       tm.joined_at,
       u.full_name,
       u.email,
       u.roll_number
     FROM tenant_members tm
     INNER JOIN users u ON u.id = tm.user_id
     WHERE tm.tenant_id = $1
     ORDER BY CASE WHEN tm.role = 'owner' THEN 0 ELSE 1 END, tm.joined_at ASC`,
    [tenantId]
  );

  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    role: r.role,
    joinedAt: r.joined_at,
    fullName: r.full_name,
    email: r.email,
    rollNumber: r.roll_number,
  }));
}

async function updateMemberRole(tenantId, targetUserId, newRole) {
  if (!['owner', 'member'].includes(newRole)) {
    throw new AppError(400, 'INVALID_ROLE', 'Role must be either "owner" or "member".');
  }

  return db.withTransaction(async (client) => {
    const memberRes = await client.query(
      'SELECT id, role FROM tenant_members WHERE tenant_id = $1 AND user_id = $2 FOR UPDATE',
      [tenantId, targetUserId]
    );

    if (memberRes.rows.length === 0) {
      throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found in this workspace.');
    }

    if (memberRes.rows[0].role === 'owner' && newRole === 'member') {
      const ownersRes = await client.query(
        `SELECT COUNT(*)::int AS count FROM tenant_members WHERE tenant_id = $1 AND role = 'owner'`,
        [tenantId]
      );
      if (ownersRes.rows[0].count <= 1) {
        throw new AppError(
          400,
          'LAST_OWNER',
          'Cannot demote the only owner of this workspace. Assign another owner first.'
        );
      }
    }

    await client.query(
      'UPDATE tenant_members SET role = $1 WHERE tenant_id = $2 AND user_id = $3',
      [newRole, tenantId, targetUserId]
    );

    return { userId: targetUserId, role: newRole };
  });
}

async function removeMember(tenantId, actorUserId, actorRole, targetUserId) {
  const isSelf = actorUserId === targetUserId;
  if (!isSelf && actorRole !== 'owner') {
    throw new AppError(403, 'OWNER_REQUIRED', 'Only workspace owners can remove other members.');
  }

  return db.withTransaction(async (client) => {
    const memberRes = await client.query(
      'SELECT id, role FROM tenant_members WHERE tenant_id = $1 AND user_id = $2 FOR UPDATE',
      [tenantId, targetUserId]
    );

    if (memberRes.rows.length === 0) {
      throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found in this workspace.');
    }

    if (memberRes.rows[0].role === 'owner') {
      const ownersRes = await client.query(
        `SELECT COUNT(*)::int AS count FROM tenant_members WHERE tenant_id = $1 AND role = 'owner'`,
        [tenantId]
      );
      if (ownersRes.rows[0].count <= 1) {
        throw new AppError(
          400,
          'LAST_OWNER',
          'Cannot remove the last owner from the workspace.'
        );
      }
    }

    await client.query('DELETE FROM tenant_members WHERE tenant_id = $1 AND user_id = $2', [
      tenantId,
      targetUserId,
    ]);

    return { removed: true };
  });
}

async function updateTenantSettings(tenantId, actorUserId, updates) {
  const { name, description, departmentOrClub, deduplicationEnabled } = updates;

  return db.withTransaction(async (client) => {
    const currentRes = await client.query('SELECT * FROM tenants WHERE id = $1 FOR UPDATE', [
      tenantId,
    ]);
    if (currentRes.rows.length === 0) {
      throw new AppError(404, 'TENANT_NOT_FOUND', 'Workspace not found.');
    }

    const curr = currentRes.rows[0];
    const nextName =
      name !== undefined && String(name).trim().length >= 2 ? String(name).trim() : curr.name;
    const nextDesc = description !== undefined ? String(description || '').trim() : curr.description;
    const nextDept =
      departmentOrClub !== undefined
        ? String(departmentOrClub || '').trim()
        : curr.department_or_club;
    const nextDedup =
      typeof deduplicationEnabled === 'boolean'
        ? deduplicationEnabled
        : curr.deduplication_enabled;

    const { rows } = await client.query(
      `UPDATE tenants
       SET name = $1, description = $2, department_or_club = $3, deduplication_enabled = $4, updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [nextName, nextDesc, nextDept, nextDedup, tenantId]
    );

    await logActivity(client, {
      tenantId,
      userId: actorUserId,
      action: 'SETTINGS_UPDATE',
      details: { deduplicationEnabled: nextDedup, name: nextName },
    });

    const t = rows[0];
    return {
      id: t.id,
      name: t.name,
      slug: t.slug,
      description: t.description,
      departmentOrClub: t.department_or_club,
      storageQuotaBytes: Number(t.storage_quota_bytes),
      deduplicationEnabled: Boolean(t.deduplication_enabled),
      createdAt: t.created_at,
    };
  });
}

/**
 * Calculates exact tenant storage usage, enforcing tenant isolation.
 */
async function computeTenantUsage(clientOrDb, tenantId, deduplicationEnabled) {
  const sumRes = await clientOrDb.query(
    `SELECT
       COALESCE(SUM(fv.size_bytes), 0)::bigint AS logical_bytes,
       COUNT(fv.id)::int AS total_versions,
       COUNT(DISTINCT fv.file_id)::int AS total_files
     FROM file_versions fv
     WHERE fv.tenant_id = $1`,
    [tenantId]
  );

  const uniqueRes = await clientOrDb.query(
    `SELECT COALESCE(SUM(sub.size_bytes), 0)::bigint AS deduplicated_bytes
     FROM (
       SELECT DISTINCT ON (sha256_hash) sha256_hash, size_bytes
       FROM file_versions
       WHERE tenant_id = $1
     ) sub`,
    [tenantId]
  );

  const logicalBytes = Number(sumRes.rows[0]?.logical_bytes || 0);
  const deduplicatedBytes = Number(uniqueRes.rows[0]?.deduplicated_bytes || 0);
  const usedBytes = deduplicationEnabled ? deduplicatedBytes : logicalBytes;

  return {
    logicalBytes,
    deduplicatedBytes,
    usedBytes,
    savedByDeduplicationBytes: Math.max(0, logicalBytes - deduplicatedBytes),
    totalVersions: sumRes.rows[0]?.total_versions || 0,
    totalFiles: sumRes.rows[0]?.total_files || 0,
  };
}

async function getTenantUsage(tenantId) {
  const tenantRes = await db.query(
    'SELECT id, name, storage_quota_bytes, deduplication_enabled FROM tenants WHERE id = $1',
    [tenantId]
  );
  if (tenantRes.rows.length === 0) {
    throw new AppError(404, 'TENANT_NOT_FOUND', 'Workspace not found.');
  }

  const tenant = tenantRes.rows[0];
  const quotaBytes = Number(tenant.storage_quota_bytes);
  const deduplicationEnabled = Boolean(tenant.deduplication_enabled);

  const stats = await computeTenantUsage(db, tenantId, deduplicationEnabled);
  const remainingBytes = Math.max(0, quotaBytes - stats.usedBytes);
  const usagePercentage = Number(
    Math.min(100, (stats.usedBytes / quotaBytes) * 100).toFixed(2)
  );

  const breakdownRes = await db.query(
    `SELECT
       f.file_type,
       COUNT(DISTINCT f.id)::int AS file_count,
       COUNT(fv.id)::int AS version_count,
       COALESCE(SUM(fv.size_bytes), 0)::bigint AS total_bytes
     FROM files f
     LEFT JOIN file_versions fv ON fv.file_id = f.id
     WHERE f.tenant_id = $1
     GROUP BY f.file_type
     ORDER BY total_bytes DESC`,
    [tenantId]
  );

  return {
    tenantId: tenant.id,
    tenantName: tenant.name,
    deduplicationEnabled,
    quotaBytes,
    usedBytes: stats.usedBytes,
    remainingBytes,
    logicalBytes: stats.logicalBytes,
    deduplicatedBytes: stats.deduplicatedBytes,
    savedByDeduplicationBytes: stats.savedByDeduplicationBytes,
    usagePercentage,
    totalFiles: stats.totalFiles,
    totalVersions: stats.totalVersions,
    quotaFormatted: formatBytes(quotaBytes),
    usedFormatted: formatBytes(stats.usedBytes),
    remainingFormatted: formatBytes(remainingBytes),
    breakdownByType: breakdownRes.rows.map((r) => ({
      fileType: r.file_type,
      fileCount: r.file_count,
      versionCount: r.version_count,
      bytes: Number(r.total_bytes),
      formatted: formatBytes(r.total_bytes),
    })),
  };
}

module.exports = {
  listUserTenants,
  createTenant,
  createInvitation,
  listInvitations,
  revokeInvitation,
  joinByInviteCode,
  listMembers,
  updateMemberRole,
  removeMember,
  updateTenantSettings,
  computeTenantUsage,
  getTenantUsage,
};
