require('dotenv').config();
const dns = require('dns');
const fs = require('fs');
const path = require('path');
const { createApp } = require('./app');
const { getPool, closePool } = require('./config/db');
const SYSTEM_CONFIG = require('./config/systemConfig');

// Prefer IPv4 DNS results on platforms like Render Free Tier where IPv6 outbound may fail
dns.setDefaultResultOrder('ipv4first');

const PORT = Number(process.env.PORT) || 5000;
const app = createApp();

async function ensureSchema() {
  if (!process.env.DATABASE_URL) return;
  try {
    const schemaPath = path.join(__dirname, '..', 'sql', 'schema.sql');
    const sql = fs.readFileSync(schemaPath, 'utf8');
    await getPool().query(sql);
    console.log('PostgreSQL schema verified/initialized successfully.');
  } catch (err) {
    console.error('Database startup verification warning:', err.code || '', err.message);
  }
}

const server = app.listen(PORT, async () => {
  console.log(
    `${SYSTEM_CONFIG.APP_NAME} API listening on port ${PORT} (Quota: ${SYSTEM_CONFIG.TENANT_QUOTA_MB} MB, Max Versions: ${SYSTEM_CONFIG.MAX_VERSIONS_PER_FILE}, Share Expiry: ${SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MINUTES}m)`
  );
  await ensureSchema();
});

async function shutdown(signal) {
  console.log(`Received ${signal}. Closing server gracefully...`);
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
