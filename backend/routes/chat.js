const express = require('express');
const { verifyToken, requireActiveUser } = require('../middleware/auth');
const { rateLimit, byUser, createQuotaStore } = require('../middleware/rateLimit');
const { prepareChat, toGemini, extractGeminiReply, normalizeGeminiModel } = require('../services/coach');

const router = express.Router();

const MAX_CONCURRENT_GEMINI = 20;
const GEMINI_TIMEOUT_MS = 25_000;
const dailyQuota = createQuotaStore({ windowMs: 86_400_000, max: 100 });
let inFlightGemini = 0;

// Gọi API trả phí → chặn IP spam trước auth (60/phút), xác thực JWT + tài khoản còn tồn tại,
// giới hạn theo tài khoản: 20/phút và 100/ngày (chỉ trừ lượt ngày sau khi qua kiểm tra hợp lệ và hoàn lại nếu upstream lỗi).
router.post(
    '/',
    rateLimit({ windowMs: 60_000, max: 60 }),
    verifyToken,
    requireActiveUser,
    rateLimit({ windowMs: 60_000, max: 20, key: byUser }),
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

        if (inFlightGemini >= MAX_CONCURRENT_GEMINI) {
            return res.status(503).json({ message: 'chat_unavailable' });
        }

        const quotaKey = byUser(req);
        const quota = dailyQuota.consume(quotaKey);
        if (!quota.allowed) {
            res.set('Retry-After', String(quota.retryAfter));
            return res.status(429).json({ message: 'chat_quota_exceeded' });
        }

        const clientAbort = new AbortController();
        const onClose = () => {
            if (!res.writableEnded) clientAbort.abort();
        };
        res.on('close', onClose);
        inFlightGemini += 1;

        try {
            const model = encodeURIComponent(normalizeGeminiModel(process.env.GEMINI_MODEL));
            const signal = AbortSignal.any([AbortSignal.timeout(GEMINI_TIMEOUT_MS), clientAbort.signal]);
            const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
                body: JSON.stringify(toGemini(chat)),
                signal,
            });
            if (response.status === 429) {
                dailyQuota.refund(quotaKey);
                await response.body?.cancel();
                return res.status(429).json({ message: 'chat_quota_exceeded' });
            }
            if (!response.ok) {
                dailyQuota.refund(quotaKey);
                const detail = await response.text().catch(() => '');
                console.error('[coach] Gemini', response.status, detail.slice(0, 300));
                return res.status(502).json({ message: 'chat_unavailable' });
            }

            const data = await response.json();
            const reply = extractGeminiReply(data);
            if (!reply) {
                dailyQuota.refund(quotaKey);
                console.error('[coach] Gemini trả về rỗng, finishReason:', data.candidates?.[0]?.finishReason);
                return res.status(502).json({ message: 'chat_unavailable' });
            }
            return res.json({ reply });
        } catch (err) {
            dailyQuota.refund(quotaKey);
            if (res.writableEnded || clientAbort.signal.aborted) {
                return;
            }
            console.error('[coach]', err?.name, err?.message);
            return res.status(502).json({ message: 'chat_unavailable' });
        } finally {
            inFlightGemini -= 1;
            res.off('close', onClose);
        }
    }
);

router._dailyQuota = dailyQuota;

module.exports = router;
