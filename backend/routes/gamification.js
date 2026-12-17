const express = require('express');
const { verifyToken } = require('../middleware/auth');
const { rateLimit, byUser } = require('../middleware/rateLimit');
const { getSummary, updateDailyGoal, completeLesson, weeklyLeaderboard } = require('../services/gamification');
const { starsFor, isValidLessonId } = require('../services/gamificationRules');

const router = express.Router();

router.get('/me/summary', verifyToken, rateLimit({ windowMs: 60_000, max: 60, key: byUser }), async (req, res) => {
    res.json(await getSummary(req.user.userId));
});

router.patch('/me/settings', verifyToken, rateLimit({ windowMs: 60_000, max: 20, key: byUser }), async (req, res) => {
    const goal = req.body?.dailyGoal;
    if (![20, 50, 100].includes(goal)) {
        return res.status(400).json({ message: 'Mục tiêu XP phải là 20, 50 hoặc 100' });
    }
    return res.json(await updateDailyGoal(req.user.userId, goal));
});

router.post('/lessons/:lessonId/complete', verifyToken, rateLimit({ windowMs: 60_000, max: 6, key: byUser }), async (req, res) => {
    const { lessonId } = req.params;
    const { correct, total } = req.body ?? {};
    if (!isValidLessonId(lessonId) || !Number.isInteger(correct)
        || !Number.isInteger(total) || total < 1 || correct < 0 || correct > total || total > 50) {
        return res.status(400).json({ message: 'Kết quả bài học không hợp lệ' });
    }
    return res.json(await completeLesson(req.user.userId, lessonId, starsFor(correct, total), total));
});

router.get('/leaderboard/weekly', rateLimit({ windowMs: 60_000, max: 60 }), async (req, res) => {
    res.json(await weeklyLeaderboard());
});

module.exports = router;
