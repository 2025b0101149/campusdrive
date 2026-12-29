/**
 * Live Integration Verification Script for Supabase PostgreSQL + Supabase Storage.
 * Run with: node tests/liveSupabaseVerification.js (after configuring backend/.env)
 */
require('dotenv').config();
const assert = require('node:assert/strict');
const db = require('../src/config/db');
const supabase = require('../src/config/supabase');

async function main() {
  console.log('1. Testing PostgreSQL connection...');
  const dbRes = await db.query('SELECT NOW() AS now');
  assert.ok(dbRes.rows[0].now);
  console.log('   OK:', dbRes.rows[0].now);

  console.log('2. Testing Supabase Storage bucket access...');
  const testKey = `healthchecks/verify-${Date.now()}.pdf`;
  const payload = Buffer.from('%PDF-1.4\n%CampusDrive Live Verification\n');
  await supabase.uploadObject(testKey, payload, 'application/pdf');
  const downloaded = await supabase.downloadObject(testKey);
  assert.equal(downloaded.toString(), payload.toString());
  await supabase.deleteObjects([testKey]);
  console.log('   OK: Upload, download, and cleanup verified against bucket:', supabase.getBucketName());

  await db.closePool();
}

main().catch(async (err) => {
  console.error('Live verification failed:', err.message);
  await db.closePool();
  process.exit(1);
});
