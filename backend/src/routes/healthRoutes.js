const express = require('express');
const SYSTEM_CONFIG = require('../config/systemConfig');
const { getCommitHash } = require('../utils/gitInfo');

const router = express.Router();

router.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    roll_no: process.env.ROLL_NO || 'YOUR_ROLL_NUMBER',
    problem: SYSTEM_CONFIG.PROBLEM_NUMBER,
    commit: getCommitHash(),
  });
});

module.exports = router;
