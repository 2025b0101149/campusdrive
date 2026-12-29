const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const healthRoutes = require('./routes/healthRoutes');
const authRoutes = require('./routes/authRoutes');
const tenantRoutes = require('./routes/tenantRoutes');
const fileRoutes = require('./routes/fileRoutes');
const { publicShareRouter, apiShareRouter } = require('./routes/shareRoutes');
const activityRoutes = require('./routes/activityRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const { generalLimiter } = require('./middleware/rateLimiter');
const { AppError, notFoundHandler, errorHandler } = require('./middleware/errorHandler');

function createAllowedOrigins() {
  const raw = process.env.FRONTEND_URL || 'http://localhost:5173';
  return raw
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function createApp() {
  const app = express();

  // Trust proxy headers on Render / reverse proxies for accurate rate limiting
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const allowedOrigins = createAllowedOrigins();
  app.use(
    cors({
      origin(origin, callback) {
        // Allow non-browser clients (curl, health probes) and configured frontend origins
        if (!origin) return callback(null, true);
        const normalized = origin.replace(/\/+$/, '');
        if (allowedOrigins.includes(normalized) || allowedOrigins.includes('*')) {
          return callback(null, true);
        }
        return callback(new AppError(403, 'CORS_NOT_ALLOWED', `CORS origin not allowed: ${origin}`));
      },
      credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Tenant-ID'],
      exposedHeaders: ['Content-Disposition'],
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(generalLimiter);

  // Required top-level routes
  app.use('/', healthRoutes);
  app.use('/', publicShareRouter);

  // REST API routes
  app.use('/api', dashboardRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/tenants', tenantRoutes);
  app.use('/api/files', fileRoutes);
  app.use('/api/shares', apiShareRouter);
  app.use('/api/activity', activityRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
