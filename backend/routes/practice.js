const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth');
const { rateLimit, byUser } = require('../middleware/rateLimit');
const {
  createPracticeResult,
  getPracticeStats,
} = require('../controllers/practiceController');

// Kết quả do trình duyệt chấm (nhận diện chạy trên máy người dùng) nên chỉ chặn spam XP, không kiểm chứng được.
router.post('/results', verifyToken, rateLimit({ windowMs: 60_000, max: 30, key: byUser }), createPracticeResult);
router.get('/stats', verifyToken, rateLimit({ windowMs: 60_000, max: 60, key: byUser }), getPracticeStats);

module.exports = router;
