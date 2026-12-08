// Giới hạn số lần gọi theo IP trong một khoảng thời gian (chống dò mật khẩu).
// shortcut: đếm trong bộ nhớ của một tiến trình; chạy nhiều instance thì chuyển sang store dùng chung (Redis).
function rateLimit({ windowMs, max, message = 'Thử quá nhiều lần, vui lòng đợi rồi thử lại' }) {
    const hits = new Map(); // ip -> { count, reset }

    return (req, res, next) => {
        const now = Date.now();
        let h = hits.get(req.ip);
        if (!h || h.reset <= now) {
            h = { count: 0, reset: now + windowMs };
            hits.set(req.ip, h);
        }
        if (++h.count > max) {
            res.set('Retry-After', String(Math.ceil((h.reset - now) / 1000)));
            return res.status(429).json({ message });
        }
        // Dọn các IP đã hết hạn để Map không phình mãi
        if (hits.size > 10000) for (const [ip, v] of hits) if (v.reset <= now) hits.delete(ip);
        next();
    };
}

module.exports = { rateLimit };
