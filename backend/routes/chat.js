const express = require('express');
const { verifyToken } = require('../middleware/auth');
const { rateLimit, byUser } = require('../middleware/rateLimit');
const { prepareChat } = require('../services/coach');

const router = express.Router();

// Gọi API trả phí → bắt buộc đăng nhập, giới hạn theo tài khoản: 20/phút và 100/ngày.
router.post('/', rateLimit({ windowMs: 60_000, max: 20 }), verifyToken,
    rateLimit({ windowMs: 60_000, max: 20, key: byUser }),
    rateLimit({ windowMs: 86_400_000, max: 100, key: byUser, message: 'chat_quota_exceeded' }),
    async (req, res) => {
        const key = process.env.ANTHROPIC_API_KEY;
        if (!key?.trim()) return res.status(503).json({ message: 'chat_unavailable' });
        const chat = prepareChat(req.body);
        if (!chat) return res.status(400).json({ message: 'chat_invalid_request' });

        try {
            const response = await fetch('https://api.anthropic.com/v1/messages', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-api-key': key,
                    'anthropic-version': '2023-06-01',
                },
                body: JSON.stringify({
                    model: process.env.CHAT_MODEL?.trim() || 'claude-haiku-5-5',
                    max_tokens: 600,
                    ...chat,
                }),
                signal: AbortSignal.timeout(15_000),
            });
            if (!response.ok) {
                await response.body?.cancel();
                return res.status(502).json({ message: 'chat_unavailable' });
            }

            const { content } = await response.json();
            const reply = content?.filter(block => block.type === 'text').map(block => block.text).join('\n').trim();
            if (!reply) return res.status(502).json({ message: 'chat_unavailable' });
            return res.json({ reply });
        } catch {
            return res.status(502).json({ message: 'chat_unavailable' });
        }
    }
);

module.exports = router;
