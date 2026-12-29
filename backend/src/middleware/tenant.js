const db = require('../config/db');

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isValidUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

/**
 * Enforces strict tenant isolation on every tenant-scoped endpoint.
 * Never trusts a tenant ID from the frontend without verifying authenticated membership in PostgreSQL.
 */
function requireTenantMember(options = { paramKey: null }) {
  return async function tenantMemberMiddleware(req, res, next) {
    try {
      const paramTenantId = options.paramKey ? req.params[options.paramKey] : null;
      const headerTenantId = req.headers['x-tenant-id'];

      const tenantId = (paramTenantId || headerTenantId || '').trim();

      if (!tenantId) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'TENANT_REQUIRED',
            message: 'Workspace tenant ID is required via X-Tenant-ID header or route parameter.',
          },
        });
      }

      if (!isValidUuid(tenantId)) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_TENANT_ID',
            message: 'Provided tenant ID is not a valid UUID.',
          },
        });
      }

      // If both header and route param are present, ensure they do not conflict
      if (paramTenantId && headerTenantId && paramTenantId.trim() !== headerTenantId.trim()) {
        return res.status(403).json({
          success: false,
          error: {
            code: 'TENANT_MISMATCH',
            message: 'Tenant workspace mismatch between route and header.',
          },
        });
      }

      const { rows } = await db.query(
        `SELECT
           tm.role,
           tm.joined_at,
           t.id,
           t.name,
           t.slug,
           t.description,
           t.department_or_club,
           t.storage_quota_bytes,
           t.deduplication_enabled,
           t.created_by,
           t.created_at
         FROM tenant_members tm
         INNER JOIN tenants t ON t.id = tm.tenant_id
         WHERE tm.tenant_id = $1 AND tm.user_id = $2`,
        [tenantId, req.user.id]
      );

      if (rows.length === 0) {
        return res.status(403).json({
          success: false,
          error: {
            code: 'FORBIDDEN_TENANT_ACCESS',
            message: 'Access denied. You are not an authorized member of this workspace.',
          },
        });
      }

      const record = rows[0];
      req.tenant = {
        id: record.id,
        name: record.name,
        slug: record.slug,
        description: record.description,
        departmentOrClub: record.department_or_club,
        storageQuotaBytes: Number(record.storage_quota_bytes),
        deduplicationEnabled: Boolean(record.deduplication_enabled),
        createdBy: record.created_by,
        createdAt: record.created_at,
      };
      req.tenantRole = record.role;

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

/**
 * Restricts sensitive workspace operations to the tenant Owner role.
 */
function requireTenantOwner(req, res, next) {
  if (!req.tenantRole || req.tenantRole !== 'owner') {
    return res.status(403).json({
      success: false,
      error: {
        code: 'OWNER_REQUIRED',
        message: 'Only workspace owners are permitted to perform this action.',
      },
    });
  }
  return next();
}

module.exports = {
  isValidUuid,
  requireTenantMember,
  requireTenantOwner,
};
