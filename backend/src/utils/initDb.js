require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { getPool, closePool } = require('../config/db');

async function initDb() {
  const schemaPath = path.join(__dirname, '..', '..', 'sql', 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  console.log('Applying PostgreSQL schema from sql/schema.sql...');
  await getPool().query(sql);
  console.log('Database schema initialized successfully.');
}

initDb()
  .catch((err) => {
    console.error('Failed to initialize database:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
