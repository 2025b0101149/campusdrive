/**
 * Central System Configuration for CampusDrive
 * ABES Engineering College Cloud Hackathon 2026 – Problem Statement 3
 *
 * Mandatory system constraints are defined in this single authoritative module.
 */

const MB = 1024 * 1024;

const SYSTEM_CONFIG = Object.freeze({
  // Problem Statement 3 identification
  APP_NAME: 'CampusDrive',
  PROBLEM_NUMBER: 3,

  // Mandatory limits (exact values required by specification)
  TENANT_QUOTA_MB: 15,
  TENANT_QUOTA_BYTES: 15 * MB, // 15,728,640 bytes

  SHARE_LINK_EXPIRY_MINUTES: 10,
  SHARE_LINK_EXPIRY_MS: 10 * 60 * 1000, // 600,000 ms

  MAX_VERSIONS_PER_FILE: 3,

  // Allowed file formats: PDF, PNG, JPG, DOCX
  ALLOWED_FORMATS: Object.freeze(['PDF', 'PNG', 'JPG', 'DOCX']),

  ALLOWED_EXTENSIONS: Object.freeze(['.pdf', '.png', '.jpg', '.jpeg', '.docx']),

  ALLOWED_MIME_TYPES: Object.freeze([
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/jpg',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ]),

  FORMAT_BY_EXTENSION: Object.freeze({
    '.pdf': 'PDF',
    '.png': 'PNG',
    '.jpg': 'JPG',
    '.jpeg': 'JPG',
    '.docx': 'DOCX',
  }),

  MIME_BY_FORMAT: Object.freeze({
    PDF: ['application/pdf'],
    PNG: ['image/png'],
    JPG: ['image/jpeg', 'image/jpg'],
    DOCX: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  }),

  // Security & Operational Settings
  BCRYPT_SALT_ROUNDS: 12,
  INVITE_CODE_PREFIX: 'ABES',
  SHARE_TOKEN_BYTES: 32, // 256-bit cryptographically secure random token
  DEFAULT_DEDUPLICATION_ENABLED: process.env.DEFAULT_DEDUPLICATION_ENABLED === 'true',
});

module.exports = SYSTEM_CONFIG;
