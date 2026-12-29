const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const db = require('../config/db');
const SYSTEM_CONFIG = require('../config/systemConfig');
const { getJwtSecret } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const { slugify } = require('../utils/formatters');
const { logActivity } = require('./activityService');

function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      name: user.full_name,
    },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

function formatUser(row) {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    rollNumber: row.roll_number || null,
    createdAt: row.created_at,
  };
}

async function getUserTenants(clientOrDb, userId) {
  const { rows } = await clientOrDb.query(
    `SELECT
       t.id,
       t.name,
       t.slug,
       t.description,
       t.department_or_club,
       t.storage_quota_bytes,
       t.deduplication_enabled,
       t.created_at,
       tm.role,
       tm.joined_at
     FROM tenant_members tm
     INNER JOIN tenants t ON t.id = tm.tenant_id
     WHERE tm.user_id = $1
     ORDER BY tm.joined_at ASC`,
    [userId]
  );

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    description: r.description,
    departmentOrClub: r.department_or_club,
    storageQuotaBytes: Number(r.storage_quota_bytes),
    deduplicationEnabled: Boolean(r.deduplication_enabled),
    role: r.role,
    joinedAt: r.joined_at,
    createdAt: r.created_at,
  }));
}

async function register({
  fullName,
  email,
  password,
  rollNumber,
  tenantName,
  departmentOrClub,
  inviteCode,
}) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const trimmedName = String(fullName || '').trim();

  if (!trimmedName || trimmedName.length < 2) {
    throw new AppError(400, 'INVALID_NAME', 'Full name must be at least 2 characters.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new AppError(400, 'INVALID_EMAIL', 'Please enter a valid email address.');
  }
  if (!password || String(password).length < 8) {
    throw new AppError(400, 'WEAK_PASSWORD', 'Password must be at least 8 characters long.');
  }

  const passwordHash = await bcrypt.hash(String(password), SYSTEM_CONFIG.BCRYPT_SALT_ROUNDS);

  return db.withTransaction(async (client) => {
    const existing = await client.query('SELECT id FROM users WHERE LOWER(email) = $1', [
      normalizedEmail,
    ]);
    if (existing.rows.length > 0) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
    }

    const userRes = await client.query(
      `INSERT INTO users (full_name, email, password_hash, roll_number)
       VALUES ($1, $2, $3, $4)
       RETURNING id, full_name, email, roll_number, created_at`,
      [trimmedName, normalizedEmail, passwordHash, rollNumber ? String(rollNumber).trim() : null]
    );
    const user = userRes.rows[0];

    if (tenantName && String(tenantName).trim()) {
      const cleanTenantName = String(tenantName).trim();
      const baseSlug = slugify(cleanTenantName) || 'workspace';
      const uniqueSuffix = crypto.randomBytes(2).toString('hex');
      const slug = `${baseSlug}-${uniqueSuffix}`;

      const tenantRes = await client.query(
        `INSERT INTO tenants (name, slug, department_or_club, storage_quota_bytes, deduplication_enabled, created_by)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [
          cleanTenantName,
          slug,
          departmentOrClub ? String(departmentOrClub).trim() : cleanTenantName,
          SYSTEM_CONFIG.TENANT_QUOTA_BYTES,
          SYSTEM_CONFIG.DEFAULT_DEDUPLICATION_ENABLED,
          user.id,
        ]
      );

      await client.query(
        `INSERT INTO tenant_members (tenant_id, user_id, role)
         VALUES ($1, $2, 'owner')`,
        [tenantRes.rows[0].id, user.id]
      );
    } else if (inviteCode && String(inviteCode).trim()) {
      const normalizedCode = String(inviteCode).trim().toUpperCase();
      const invRes = await client.query(
        `SELECT * FROM invitations WHERE code = $1 FOR UPDATE`,
        [normalizedCode]
      );

      if (invRes.rows.length === 0) {
        throw new AppError(404, 'INVALID_INVITE_CODE', 'Invite code was not found.');
      }

      const inv = invRes.rows[0];
      if (inv.revoked_at) {
        throw new AppError(403, 'INVITE_REVOKED', 'This invite code has been revoked.');
      }
      if (inv.expires_at && new Date(inv.expires_at) < new Date()) {
        throw new AppError(410, 'INVITE_EXPIRED', 'This invite code has expired.');
      }
      if (inv.max_uses !== null && inv.use_count >= inv.max_uses) {
        throw new AppError(403, 'INVITE_EXHAUSTED', 'This invite code has reached its usage limit.');
      }

      await client.query(
        `INSERT INTO tenant_members (tenant_id, user_id, role)
         VALUES ($1, $2, 'member')`,
        [inv.tenant_id, user.id]
      );

      await client.query(
        `UPDATE invitations SET use_count = use_count + 1 WHERE id = $1`,
        [inv.id]
      );

      await logActivity(client, {
        tenantId: inv.tenant_id,
        userId: user.id,
        action: 'MEMBER_JOIN',
        details: { inviteCode: normalizedCode, via: 'registration' },
      });
    }

    const tenants = await getUserTenants(client, user.id);
    const token = signToken(user);

    return {
      token,
      user: formatUser(user),
      tenants,
    };
  });
}

async function login({ email, password }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail || !password) {
    throw new AppError(400, 'MISSING_CREDENTIALS', 'Email and password are required.');
  }

  const { rows } = await db.query(
    `SELECT id, full_name, email, password_hash, roll_number, created_at
     FROM users
     WHERE LOWER(email) = $1`,
    [normalizedEmail]
  );

  if (rows.length === 0) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  const user = rows[0];
  const validPassword = await bcrypt.compare(String(password), user.password_hash);
  if (!validPassword) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  const tenants = await getUserTenants(db, user.id);
  const token = signToken(user);

  return {
    token,
    user: formatUser(user),
    tenants,
  };
}

async function getProfile(userId) {
  const { rows } = await db.query(
    `SELECT id, full_name, email, roll_number, created_at
     FROM users WHERE id = $1`,
    [userId]
  );

  if (rows.length === 0) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
  }

  const tenants = await getUserTenants(db, userId);
  return {
    user: formatUser(rows[0]),
    tenants,
  };
}

module.exports = {
  register,
  login,
  getProfile,
  getUserTenants,
};
