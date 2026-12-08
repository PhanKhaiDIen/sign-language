const express = require('express');
const router = express.Router();
const { register, login } = require('../controllers/authController');
const { rateLimit } = require('../middleware/rateLimit');

router.post('/register', rateLimit({ windowMs: 60 * 60 * 1000, max: 10 }), register);
router.post('/login', rateLimit({ windowMs: 15 * 60 * 1000, max: 10 }), login);

module.exports = router;
