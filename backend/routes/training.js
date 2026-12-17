const express = require('express');
const router = express.Router();
const { getAllSamples, bulkInsertSamples, clearAllSamples } = require('../controllers/trainingController');
const { verifyToken, requireAdmin } = require('../middleware/auth');
const { rateLimit } = require('../middleware/rateLimit');

router.get('/', rateLimit({ windowMs: 60_000, max: 60 }), getAllSamples); // Public — Predictor/Practice cần đọc
router.post('/bulk', verifyToken, requireAdmin, express.json({ limit: '10mb' }), bulkInsertSamples); // ?replace=true để ghi đè toàn bộ
router.delete('/', verifyToken, requireAdmin, clearAllSamples);

module.exports = router;
