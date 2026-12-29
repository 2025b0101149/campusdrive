// Mirrors backend/src/config/systemConfig.js for client-side UI validation & display.
// All limits are strictly enforced on the backend.
export const SYSTEM_CONFIG = Object.freeze({
  APP_NAME: 'CampusDrive',
  TENANT_QUOTA_MB: 15,
  TENANT_QUOTA_BYTES: 15 * 1024 * 1024,
  SHARE_LINK_EXPIRY_MINUTES: 10,
  MAX_VERSIONS_PER_FILE: 3,
  ALLOWED_FORMATS: ['PDF', 'PNG', 'JPG', 'DOCX'],
  ALLOWED_EXTENSIONS: ['.pdf', '.png', '.jpg', '.jpeg', '.docx'],
  ACCEPT_ATTR:
    '.pdf,.png,.jpg,.jpeg,.docx,application/pdf,image/png,image/jpeg,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
});
