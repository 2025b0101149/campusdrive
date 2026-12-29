const express = require('express');
const activityService = require('../services/activityService');
const { authenticate } = require('../middleware/auth');
const { requireTenantMember } = require('../middleware/tenant');

const router = express.Router();

router.use(authenticate, requireTenantMember());

// GET /api/activity - Tenant-isolated activity log
router.get('/', async (req, res, next) => {
  try {
    const data = await activityService.listActivities(req.tenant.id, {
      action: req.query.action,
      search: req.query.search,
      limit: req.query.limit,
      offset: req.query.offset,
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
