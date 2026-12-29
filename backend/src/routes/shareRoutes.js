const express = require('express');
const shareService = require('../services/shareService');
const { authenticate } = require('../middleware/auth');
const { requireTenantMember, isValidUuid } = require('../middleware/tenant');
const { shareLimiter } = require('../middleware/rateLimiter');
const { AppError } = require('../middleware/errorHandler');

const publicShareRouter = express.Router();
const apiShareRouter = express.Router();

// GET /s/:token - Public expiring share download endpoint (never exposes Supabase Storage URL)
publicShareRouter.get('/s/:token', shareLimiter, async (req, res, next) => {
  try {
    const result = await shareService.resolveAndDownloadShareToken(req.params.token);
    res.setHeader('Content-Type', result.mimeType);
    res.setHeader('Content-Length', result.buffer.length);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(result.filename)}`
    );
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(result.buffer);
  } catch (err) {
    next(err);
  }
});

// Public metadata inspection for frontend share viewer
apiShareRouter.get('/public/:token', shareLimiter, async (req, res, next) => {
  try {
    const info = await shareService.getShareTokenInfo(req.params.token);
    res.status(200).json({ success: true, data: info });
  } catch (err) {
    next(err);
  }
});

// Authenticated tenant-isolated share management
apiShareRouter.get('/', authenticate, requireTenantMember(), async (req, res, next) => {
  try {
    const shareLinks = await shareService.listTenantShareLinks(req.tenant.id);
    res.status(200).json({ success: true, data: { shareLinks } });
  } catch (err) {
    next(err);
  }
});

apiShareRouter.delete('/:shareId', authenticate, requireTenantMember(), async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.shareId)) {
      throw new AppError(400, 'INVALID_SHARE_ID', 'Invalid share link ID.');
    }
    const result = await shareService.revokeShareLink(
      req.tenant.id,
      req.user.id,
      req.params.shareId
    );
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

module.exports = {
  publicShareRouter,
  apiShareRouter,
};
