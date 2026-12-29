const express = require('express');
const tenantService = require('../services/tenantService');
const { authenticate } = require('../middleware/auth');
const { requireTenantMember, requireTenantOwner, isValidUuid } = require('../middleware/tenant');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();

router.use(authenticate);

// List workspaces the authenticated user belongs to
router.get('/', async (req, res, next) => {
  try {
    const tenants = await tenantService.listUserTenants(req.user.id);
    res.status(200).json({ success: true, data: { tenants } });
  } catch (err) {
    next(err);
  }
});

// Create a new isolated tenant workspace (assigns creator as owner)
router.post('/', async (req, res, next) => {
  try {
    const tenant = await tenantService.createTenant(req.user.id, req.body || {});
    res.status(201).json({ success: true, data: { tenant } });
  } catch (err) {
    next(err);
  }
});

// Join a workspace using an invite code
router.post('/join', async (req, res, next) => {
  try {
    const result = await tenantService.joinByInviteCode(req.user.id, req.body?.inviteCode);
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// Get storage usage and quota statistics for a tenant (strict membership check)
router.get('/:id/usage', requireTenantMember({ paramKey: 'id' }), async (req, res, next) => {
  try {
    const usage = await tenantService.getTenantUsage(req.tenant.id);
    res.status(200).json({ success: true, data: usage });
  } catch (err) {
    next(err);
  }
});

// Update workspace settings (Owner only)
router.patch(
  '/:id/settings',
  requireTenantMember({ paramKey: 'id' }),
  requireTenantOwner,
  async (req, res, next) => {
    try {
      const tenant = await tenantService.updateTenantSettings(
        req.tenant.id,
        req.user.id,
        req.body || {}
      );
      res.status(200).json({ success: true, data: { tenant } });
    } catch (err) {
      next(err);
    }
  }
);

// List workspace members
router.get('/:id/members', requireTenantMember({ paramKey: 'id' }), async (req, res, next) => {
  try {
    const members = await tenantService.listMembers(req.tenant.id);
    res.status(200).json({ success: true, data: { members } });
  } catch (err) {
    next(err);
  }
});

// Update member role (Owner only)
router.patch(
  '/:id/members/:userId',
  requireTenantMember({ paramKey: 'id' }),
  requireTenantOwner,
  async (req, res, next) => {
    try {
      if (!isValidUuid(req.params.userId)) {
        throw new AppError(400, 'INVALID_USER_ID', 'Invalid member user ID.');
      }
      const updated = await tenantService.updateMemberRole(
        req.tenant.id,
        req.params.userId,
        req.body?.role
      );
      res.status(200).json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

// Remove member or leave workspace
router.delete(
  '/:id/members/:userId',
  requireTenantMember({ paramKey: 'id' }),
  async (req, res, next) => {
    try {
      if (!isValidUuid(req.params.userId)) {
        throw new AppError(400, 'INVALID_USER_ID', 'Invalid member user ID.');
      }
      const result = await tenantService.removeMember(
        req.tenant.id,
        req.user.id,
        req.tenantRole,
        req.params.userId
      );
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

// Generate invite code (Owner only)
router.post(
  '/:id/invitations',
  requireTenantMember({ paramKey: 'id' }),
  requireTenantOwner,
  async (req, res, next) => {
    try {
      const invitation = await tenantService.createInvitation(
        req.tenant.id,
        req.user.id,
        req.body || {}
      );
      res.status(201).json({ success: true, data: { invitation } });
    } catch (err) {
      next(err);
    }
  }
);

// List invite codes (Owner only)
router.get(
  '/:id/invitations',
  requireTenantMember({ paramKey: 'id' }),
  requireTenantOwner,
  async (req, res, next) => {
    try {
      const invitations = await tenantService.listInvitations(req.tenant.id);
      res.status(200).json({ success: true, data: { invitations } });
    } catch (err) {
      next(err);
    }
  }
);

// Revoke invite code (Owner only)
router.delete(
  '/:id/invitations/:inviteId',
  requireTenantMember({ paramKey: 'id' }),
  requireTenantOwner,
  async (req, res, next) => {
    try {
      if (!isValidUuid(req.params.inviteId)) {
        throw new AppError(400, 'INVALID_INVITE_ID', 'Invalid invitation ID.');
      }
      const result = await tenantService.revokeInvitation(req.tenant.id, req.params.inviteId);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
