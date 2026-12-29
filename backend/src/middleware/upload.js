const multer = require('multer');
const SYSTEM_CONFIG = require('../config/systemConfig');

// Memory storage avoids writing uploaded files permanently to backend disk.
// A 25 MB transport cap prevents memory exhaustion while letting files slightly over
// the 15 MB tenant quota reach our quota validator so exact used/requested/remaining bytes are returned.
const MAX_UPLOAD_PAYLOAD_BYTES = 25 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_PAYLOAD_BYTES,
    files: 1,
  },
});

function handleSingleFileUpload(req, res, next) {
  const uploader = upload.single('file');
  uploader(req, res, (err) => {
    if (!err) {
      return next();
    }

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          success: false,
          error: {
            code: 'PAYLOAD_TOO_LARGE',
            message: `File exceeds the maximum upload limit. Tenant storage quota is ${SYSTEM_CONFIG.TENANT_QUOTA_MB} MB.`,
            quotaBytes: SYSTEM_CONFIG.TENANT_QUOTA_BYTES,
          },
        });
      }

      return res.status(400).json({
        success: false,
        error: {
          code: err.code || 'UPLOAD_ERROR',
          message: err.message || 'File upload failed.',
        },
      });
    }

    return next(err);
  });
}

module.exports = {
  handleSingleFileUpload,
  MAX_UPLOAD_PAYLOAD_BYTES,
};
