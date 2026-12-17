const express = require('express');
const router = express.Router();
const { register, login } = require('../controllers/authController');
const { rateLimit, normalizeIp } = require('../middleware/rateLimit');

const byEmail = req => {
    const raw = req.body?.email;
    if (typeof raw === 'string') {
        const email = raw.trim().toLowerCase();
        if (email) return `e:${email.slice(0, 255)}`;
    }
    return `ip:${normalizeIp(req.ip)}`;
};

router.post('/register', rateLimit({ windowMs: 60 * 60 * 1000, max: 10 }), register);
router.post(
    '/login',
    rateLimit({ windowMs: 15 * 60 * 1000, max: 10 }),
    rateLimit({ windowMs: 15 * 60 * 1000, max: 10, key: byEmail }),
    login
);

module.exports = router;
