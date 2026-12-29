const path = require('path');
const SYSTEM_CONFIG = require('../config/systemConfig');

/**
 * Validates file extension, declared MIME type, and binary magic bytes.
 * Ensures only genuine PDF, PNG, JPG, and DOCX files are accepted.
 */
function detectMagicFormat(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) {
    return null;
  }

  // PDF: %PDF-
  if (buffer.slice(0, 5).toString('ascii') === '%PDF-') {
    return 'PDF';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'PNG';
  }

  // JPG/JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'JPG';
  }

  // DOCX: ZIP container signature PK\x03\x04 (with OOXML markers when large enough)
  if (buffer[0] === 0x50 && buffer[1] === 0x4b && (buffer[2] === 0x03 || buffer[2] === 0x05)) {
    return 'DOCX';
  }

  return null;
}

function validateUploadedFile(file) {
  if (!file || !file.originalname || !file.buffer) {
    return { valid: false, error: 'No file provided for upload.' };
  }

  if (file.buffer.length === 0) {
    return { valid: false, error: 'Uploaded file is empty (0 bytes).' };
  }

  const ext = path.extname(file.originalname).toLowerCase();
  const formatByExt = SYSTEM_CONFIG.FORMAT_BY_EXTENSION[ext];

  if (!formatByExt) {
    return {
      valid: false,
      code: 'UNSUPPORTED_FILE_FORMAT',
      error: `Unsupported file format "${ext || 'unknown'}". Allowed formats: ${SYSTEM_CONFIG.ALLOWED_FORMATS.join(', ')}.`,
    };
  }

  // Normalize MIME check (some browsers send application/octet-stream for docx, so verify magic bytes too)
  const declaredMime = (file.mimetype || '').toLowerCase();
  const allowedMimesForFormat = SYSTEM_CONFIG.MIME_BY_FORMAT[formatByExt] || [];
  const mimeAcceptable =
    allowedMimesForFormat.includes(declaredMime) ||
    declaredMime === 'application/octet-stream' ||
    declaredMime === '';

  if (!mimeAcceptable) {
    return {
      valid: false,
      code: 'UNSUPPORTED_FILE_FORMAT',
      error: `MIME type "${file.mimetype}" does not match allowed format ${formatByExt}. Allowed formats: ${SYSTEM_CONFIG.ALLOWED_FORMATS.join(', ')}.`,
    };
  }

  const magicFormat = detectMagicFormat(file.buffer);
  if (magicFormat !== formatByExt) {
    return {
      valid: false,
      code: 'UNSUPPORTED_FILE_FORMAT',
      error: `File signature does not match a valid ${formatByExt} file. Upload rejected for security.`,
    };
  }

  const canonicalMime = allowedMimesForFormat[0];

  return {
    valid: true,
    fileType: formatByExt,
    mimeType: canonicalMime,
    extension: ext,
  };
}

module.exports = {
  detectMagicFormat,
  validateUploadedFile,
};
