const express = require('express');
const router = express.Router();
const { getAllSamples, bulkInsertSamples, clearAllSamples } = require('../controllers/trainingController');
const { verifyToken, requireAdmin } = require('../middleware/auth');

router.get('/', getAllSamples);                                       // Public — Predictor/Practice cần đọc
router.post('/bulk', verifyToken, requireAdmin, bulkInsertSamples);   // ?replace=true để ghi đè toàn bộ
router.delete('/', verifyToken, requireAdmin, clearAllSamples);

module.exports = router;
