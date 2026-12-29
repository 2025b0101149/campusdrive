const test = require('node:test');
const assert = require('node:assert/strict');
const SYSTEM_CONFIG = require('../src/config/systemConfig');

test('Mandatory system configuration constants match Problem Statement 3 exactly', () => {
  assert.equal(SYSTEM_CONFIG.PROBLEM_NUMBER, 3);
  assert.equal(SYSTEM_CONFIG.TENANT_QUOTA_MB, 15);
  assert.equal(SYSTEM_CONFIG.TENANT_QUOTA_BYTES, 15 * 1024 * 1024);
  assert.equal(SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MINUTES, 10);
  assert.equal(SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MS, 10 * 60 * 1000);
  assert.equal(SYSTEM_CONFIG.MAX_VERSIONS_PER_FILE, 3);
  assert.deepEqual(SYSTEM_CONFIG.ALLOWED_FORMATS, ['PDF', 'PNG', 'JPG', 'DOCX']);
  assert.ok(Object.isFrozen(SYSTEM_CONFIG));
});
