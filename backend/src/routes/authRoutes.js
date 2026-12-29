const express = require('express');
const authService = require('../services/authService');
const { authenticate } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const result = await authService.register(req.body || {});
    res.status(201).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const result = await authService.login(req.body || {});
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', authenticate, (_req, res) => {
  res.status(200).json({
    success: true,
    data: { message: 'Logged out successfully.' },
  });
});

router.get('/me', authenticate, async (req, res, next) => {
  try {
    const data = await authService.getProfile(req.user.id);
    res.status(200).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
