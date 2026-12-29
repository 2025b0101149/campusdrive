const express = require('express');
const fileService = require('../services/fileService');
const shareService = require('../services/shareService');
const { authenticate } = require('../middleware/auth');
const { requireTenantMember, isValidUuid } = require('../middleware/tenant');
const { handleSingleFileUpload } = require('../middleware/upload');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();

router.use(authenticate, requireTenantMember());

// POST /api/files - Upload new file or new version to Supabase Storage
router.post('/', handleSingleFileUpload, async (req, res, next) => {
  try {
    if (!req.file) {
      throw new AppError(400, 'FILE_REQUIRED', 'Please attach a file under the "file" field.');
    }
    const result = await fileService.uploadFile(req.tenant.id, req.user.id, req.file);
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// GET /api/files - List files in current tenant with search, filter, sort
router.get('/', async (req, res, next) => {
  try {
    const files = await fileService.listFiles(req.tenant.id, {
      search: req.query.search,
      type: req.query.type,
      sortBy: req.query.sortBy,
      sortOrder: req.query.sortOrder,
    });
    res.status(200).json({ success: true, data: { files } });
  } catch (err) {
    next(err);
  }
});

// GET /api/files/:id - File metadata
router.get('/:id', async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      throw new AppError(400, 'INVALID_FILE_ID', 'Invalid file ID.');
    }
    const file = await fileService.getFileDetails(req.tenant.id, req.params.id);
    res.status(200).json({ success: true, data: { file } });
  } catch (err) {
    next(err);
  }
});

// GET /api/files/:id/download - Stream file bytes from Supabase Storage
router.get('/:id/download', async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      throw new AppError(400, 'INVALID_FILE_ID', 'Invalid file ID.');
    }
    const versionId = req.query.versionId || null;
    if (versionId && !isValidUuid(versionId)) {
      throw new AppError(400, 'INVALID_VERSION_ID', 'Invalid version ID.');
    }

    const isPreview = req.query.preview === '1' || req.query.preview === 'true';
    const result = await fileService.downloadFileContent(req.tenant.id, req.user.id, req.params.id, {
      versionId,
      isPreview,
    });

    const disposition = isPreview ? 'inline' : 'attachment';
    res.setHeader('Content-Type', result.mimeType);
    res.setHeader('Content-Length', result.buffer.length);
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename*=UTF-8''${encodeURIComponent(result.filename)}`
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(result.buffer);
  } catch (err) {
    next(err);
  }
});

// GET /api/files/:id/versions - Version history (max 3 retained)
router.get('/:id/versions', async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      throw new AppError(400, 'INVALID_FILE_ID', 'Invalid file ID.');
    }
    const data = await fileService.listFileVersions(req.tenant.id, req.params.id);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// POST /api/files/:id/versions/:versionId/restore - Restore previous version
router.post('/:id/versions/:versionId/restore', async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id) || !isValidUuid(req.params.versionId)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid file or version ID.');
    }
    const result = await fileService.restoreVersion(
      req.tenant.id,
      req.user.id,
      req.params.id,
      req.params.versionId
    );
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// POST /api/files/:id/share - Generate 10-minute expiring share link
router.post('/:id/share', async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      throw new AppError(400, 'INVALID_FILE_ID', 'Invalid file ID.');
    }
    const shareLink = await shareService.createShareLink(req.tenant.id, req.user.id, req.params.id);
    res.status(201).json({ success: true, data: { shareLink } });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/files/:id - Delete file & all versions, freeing quota
router.delete('/:id', async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      throw new AppError(400, 'INVALID_FILE_ID', 'Invalid file ID.');
    }
    const result = await fileService.deleteFile(req.tenant.id, req.user.id, req.params.id);
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
