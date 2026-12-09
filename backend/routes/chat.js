const express = require('express');
const { verifyToken } = require('../middleware/auth');
const { rateLimit, byUser } = require('../middleware/rateLimit');
const { prepareChat, toGemini } = require('../services/coach');

const router = express.Router();

// Gọi API trả phí → bắt buộc đăng nhập, giới hạn theo tài khoản: 20/phút và 100/ngày.
router.post('/', rateLimit({ windowMs: 60_000, max: 20 }), verifyToken,
    rateLimit({ windowMs: 60_000, max: 20, key: byUser }),
    rateLimit({ windowMs: 86_400_000, max: 100, key: byUser, message: 'chat_quota_exceeded' }),
    async (req, res) => {
        // Google Gemini gói miễn phí (key tạo ở aistudio.google.com); gói free có giới hạn lượt/ngày.
        // Dán key vào dashboard hay dính khoảng trắng/xuống dòng/ngoặc kép → làm sạch trước khi gửi.
        const key = process.env.GEMINI_API_KEY?.trim().replace(/^["']|["']$/g, '');
        if (!key?.trim()) {
            console.error('[coach] thiếu GEMINI_API_KEY');
            return res.status(503).json({ message: 'chat_unavailable' });
        }
        const chat = prepareChat(req.body);
        if (!chat) return res.status(400).json({ message: 'chat_invalid_request' });

        try {
            const model = encodeURIComponent(process.env.GEMINI_MODEL?.trim() || 'gemini-flash-lite-latest');
            const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
                body: JSON.stringify(toGemini(chat)),
                signal: AbortSignal.timeout(25_000),
            });
            if (response.status === 429) {
                await response.body?.cancel();
                return res.status(429).json({ message: 'chat_quota_exceeded' });
            }
            if (!response.ok) {
                const detail = await response.text().catch(() => '');
                console.error('[coach] Gemini', response.status, detail.slice(0, 300));
                return res.status(502).json({ message: 'chat_unavailable' });
            }

            const data = await response.json();
            const reply = data.candidates?.[0]?.content?.parts?.map(part => part.text ?? '').join('').trim();
            if (!reply) {
                console.error('[coach] Gemini trả về rỗng, finishReason:', data.candidates?.[0]?.finishReason);
                return res.status(502).json({ message: 'chat_unavailable' });
            }
            return res.json({ reply });
        } catch (err) {
            console.error('[coach]', err?.name, err?.message);
            return res.status(502).json({ message: 'chat_unavailable' });
        }
    }
);

module.exports = router;
