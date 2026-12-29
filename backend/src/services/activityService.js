const db = require('../config/db');

/**
 * Records a tenant-scoped audit activity entry.
 * Accepts an optional transaction client so logs commit/rollback atomically with the operation.
 */
async function logActivity(
  client,
  { tenantId, userId = null, action, fileId = null, fileName = null, details = {} }
) {
  const executor = client || db;
  const { rows } = await executor.query(
    `INSERT INTO activity_logs (tenant_id, user_id, action, file_id, file_name, details)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)
     RETURNING id, tenant_id, user_id, action, file_id, file_name, details, created_at`,
    [tenantId, userId, action, fileId, fileName, JSON.stringify(details || {})]
  );
  return rows[0];
}

/**
 * Lists activity logs strictly scoped to the verified tenant.
 */
async function listActivities(tenantId, { action, search, limit = 50, offset = 0 } = {}) {
  const conditions = ['al.tenant_id = $1'];
  const params = [tenantId];

  if (action && action !== 'ALL') {
    params.push(action);
    conditions.push(`al.action = $${params.length}`);
  }

  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    conditions.push(
      `(COALESCE(al.file_name, '') ILIKE $${params.length} OR COALESCE(u.full_name, '') ILIKE $${params.length} OR al.action ILIKE $${params.length})`
    );
  }

  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const safeOffset = Math.max(Number(offset) || 0, 0);

  params.push(safeLimit);
  const limitIdx = params.length;
  params.push(safeOffset);
  const offsetIdx = params.length;

  const { rows } = await db.query(
    `SELECT
       al.id,
       al.tenant_id,
       al.user_id,
       al.action,
       al.file_id,
       al.file_name,
       al.details,
       al.created_at,
       u.full_name AS actor_name,
       u.email AS actor_email,
       u.roll_number AS actor_roll_number
     FROM activity_logs al
     LEFT JOIN users u ON u.id = al.user_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY al.created_at DESC
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    params
  );

  const countParams = params.slice(0, params.length - 2);
  const countRes = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM activity_logs al
     LEFT JOIN users u ON u.id = al.user_id
     WHERE ${conditions.join(' AND ')}`,
    countParams
  );

  return {
    activities: rows.map((r) => ({
      id: r.id,
      tenantId: r.tenant_id,
      userId: r.user_id,
      action: r.action,
      fileId: r.file_id,
      fileName: r.file_name,
      details: r.details,
      createdAt: r.created_at,
      actorName: r.actor_name || (r.action === 'SHARE_DOWNLOAD' ? 'External Share Recipient' : 'System'),
      actorEmail: r.actor_email || null,
      actorRollNumber: r.actor_roll_number || null,
    })),
    total: countRes.rows[0]?.total || 0,
  };
}

module.exports = {
  logActivity,
  listActivities,
};
