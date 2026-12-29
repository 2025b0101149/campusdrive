require('dotenv').config();
const { createApp } = require('./app');
const { closePool } = require('./config/db');
const SYSTEM_CONFIG = require('./config/systemConfig');

const PORT = Number(process.env.PORT) || 5000;
const app = createApp();

const server = app.listen(PORT, () => {
  console.log(
    `${SYSTEM_CONFIG.APP_NAME} API listening on port ${PORT} (Quota: ${SYSTEM_CONFIG.TENANT_QUOTA_MB} MB, Max Versions: ${SYSTEM_CONFIG.MAX_VERSIONS_PER_FILE}, Share Expiry: ${SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MINUTES}m)`
  );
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
