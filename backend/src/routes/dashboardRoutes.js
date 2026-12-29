const express = require('express');
const db = require('../config/db');
const SYSTEM_CONFIG = require('../config/systemConfig');
const tenantService = require('../services/tenantService');
const fileService = require('../services/fileService');
const activityService = require('../services/activityService');
const { authenticate } = require('../middleware/auth');
const { requireTenantMember } = require('../middleware/tenant');

const router = express.Router();

router.get('/config', (_req, res) => {
  res.status(200).json({
    success: true,
    data: {
      appName: SYSTEM_CONFIG.APP_NAME,
      problemNumber: SYSTEM_CONFIG.PROBLEM_NUMBER,
      tenantQuotaMb: SYSTEM_CONFIG.TENANT_QUOTA_MB,
      tenantQuotaBytes: SYSTEM_CONFIG.TENANT_QUOTA_BYTES,
      shareLinkExpiryMinutes: SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MINUTES,
      maxVersionsPerFile: SYSTEM_CONFIG.MAX_VERSIONS_PER_FILE,
      allowedFormats: SYSTEM_CONFIG.ALLOWED_FORMATS,
    },
  });
});

router.get('/dashboard/stats', authenticate, requireTenantMember(), async (req, res, next) => {
  try {
    const [usage, recentFiles, activityData, membersRes, activeSharesRes] = await Promise.all([
      tenantService.getTenantUsage(req.tenant.id),
      fileService.listFiles(req.tenant.id, { sortBy: 'date', sortOrder: 'desc' }),
      activityService.listActivities(req.tenant.id, { limit: 8, offset: 0 }),
      db.query('SELECT COUNT(*)::int AS count FROM tenant_members WHERE tenant_id = $1', [
        req.tenant.id,
      ]),
      db.query(
        `SELECT COUNT(*)::int AS count
         FROM share_links
         WHERE tenant_id = $1 AND revoked_at IS NULL AND expires_at > NOW()`,
        [req.tenant.id]
      ),
    ]);

    res.status(200).json({
      success: true,
      data: {
        usage,
        memberCount: membersRes.rows[0]?.count || 0,
        activeShareLinksCount: activeSharesRes.rows[0]?.count || 0,
        recentFiles: recentFiles.slice(0, 5),
        recentActivity: activityData.activities,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
