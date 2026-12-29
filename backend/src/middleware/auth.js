const jwt = require('jsonwebtoken');
const db = require('../config/db');

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('JWT_SECRET must be configured and at least 16 characters long');
  }
  return secret;
}

/**
 * Verifies the Bearer JWT and attaches the authenticated user to req.user.
 */
async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication required. Please provide a valid Bearer token.',
        },
      });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication token is missing.',
        },
      });
    }

    let payload;
    try {
      payload = jwt.verify(token, getJwtSecret());
    } catch (err) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_TOKEN',
          message:
            err.name === 'TokenExpiredError'
              ? 'Session expired. Please log in again.'
              : 'Invalid authentication token.',
        },
      });
    }

    const { rows } = await db.query(
      'SELECT id, full_name, email, roll_number, created_at FROM users WHERE id = $1',
      [payload.sub]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'USER_NOT_FOUND',
          message: 'Authenticated user account no longer exists.',
        },
      });
    }

    req.user = rows[0];
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  authenticate,
  getJwtSecret,
};
