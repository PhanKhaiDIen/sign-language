const net = require('node:net');

const DEFAULT_MAX_ENTRIES = 20_000;

function expandIpv6(ip) {
    let addr = ip.toLowerCase();
    if (addr.includes('.')) {
        const lastColon = addr.lastIndexOf(':');
        const v4 = addr.slice(lastColon + 1);
        if (!net.isIPv4(v4)) return null;
        const [a, b, c, d] = v4.split('.').map(Number);
        const hi = ((a << 8) | b).toString(16);
        const lo = ((c << 8) | d).toString(16);
        addr = `${addr.slice(0, lastColon + 1)}${hi}:${lo}`;
    }
    const halves = addr.split('::');
    if (halves.length > 2) return null;
    let groups;
    if (halves.length === 2) {
        const left = halves[0] ? halves[0].split(':') : [];
        const right = halves[1] ? halves[1].split(':') : [];
        const missing = 8 - left.length - right.length;
        if (missing < 0) return null;
        groups = [...left, ...Array(missing).fill('0'), ...right];
    } else {
        groups = addr.split(':');
    }
    if (groups.length !== 8) return null;
    const nums = groups.map(g => parseInt(g, 16));
    if (nums.some(n => !Number.isInteger(n) || n < 0 || n > 0xffff)) return null;
    return nums;
}

function normalizeIp(rawIp) {
    if (typeof rawIp !== 'string') return 'unknown';
    const trimmed = rawIp.trim();
    if (!trimmed) return 'unknown';
    const withoutZone = trimmed.includes('%') ? trimmed.slice(0, trimmed.indexOf('%')) : trimmed;
    const family = net.isIP(withoutZone);
    if (family === 4) return withoutZone;
    if (family === 6) {
        const groups = expandIpv6(withoutZone);
        if (!groups) return withoutZone.toLowerCase();
        // IPv4-mapped IPv6 (::ffff:a.b.c.d or ::ffff:xxxx:yyyy) → IPv4
        if (groups[0] === 0 && groups[1] === 0 && groups[2] === 0
            && groups[3] === 0 && groups[4] === 0 && groups[5] === 0xffff) {
            return `${groups[6] >> 8}.${groups[6] & 0xff}.${groups[7] >> 8}.${groups[7] & 0xff}`;
        }
        // Nhóm IPv6 theo mạng con /64 để tránh vượt giới hạn bằng cách xoay địa chỉ giao diện
        return `${groups.slice(0, 4).map(n => n.toString(16).padStart(4, '0')).join(':')}::/64`;
    }
    return withoutZone;
}

function createQuotaStore({ windowMs, max, maxEntries = DEFAULT_MAX_ENTRIES, sweepIntervalMs }) {
    const hits = new Map(); // key -> { count, reset } (insertion order = LRU)
    const interval = sweepIntervalMs ?? Math.max(1_000, Math.min(windowMs, 60_000));
    const timer = setInterval(() => {
        const now = Date.now();
        for (const [k, v] of hits) {
            if (v.reset <= now) hits.delete(k);
        }
    }, interval);
    timer.unref();

    function evictIfNeeded() {
        while (hits.size >= maxEntries) {
            const oldestKey = hits.keys().next().value;
            if (oldestKey === undefined) break;
            hits.delete(oldestKey);
        }
    }

    function consume(k, now = Date.now()) {
        let h = hits.get(k);
        if (!h || h.reset <= now) {
            if (h) hits.delete(k);
            evictIfNeeded();
            h = { count: 0, reset: now + windowMs };
            hits.set(k, h);
        } else {
            // Cập nhật vị trí LRU trong O(1)
            hits.delete(k);
            hits.set(k, h);
        }
        h.count += 1;
        const allowed = h.count <= max;
        const retryAfter = allowed ? 0 : Math.max(1, Math.ceil((h.reset - now) / 1000));
        return { allowed, count: h.count, reset: h.reset, retryAfter };
    }

    function refund(k, now = Date.now()) {
        const h = hits.get(k);
        if (!h || h.reset <= now) return;
        if (h.count > 0) h.count -= 1;
    }

    return {
        consume,
        refund,
        get size() { return hits.size; },
        clear() { hits.clear(); },
    };
}

// Giới hạn số lần gọi theo IP trong một khoảng thời gian (chống dò mật khẩu).
// shortcut: đếm trong bộ nhớ của một tiến trình; chạy nhiều instance thì chuyển sang store dùng chung (Redis).
// key: mặc định theo IP đã chuẩn hoá (/64 cho IPv6); route đã đăng nhập truyền byUser để giới hạn theo tài khoản.
function rateLimit({
    windowMs,
    max,
    message = 'Thử quá nhiều lần, vui lòng đợi rồi thử lại',
    key = req => normalizeIp(req.ip),
    maxEntries = DEFAULT_MAX_ENTRIES,
}) {
    const store = createQuotaStore({ windowMs, max, maxEntries });

    const middleware = (req, res, next) => {
        const k = key(req);
        const result = store.consume(k);
        if (!result.allowed) {
            res.set('Retry-After', String(result.retryAfter));
            return res.status(429).json({ message });
        }
        next();
    };
    middleware.store = store;
    return middleware;
}

const byUser = req => (req.user?.userId != null ? `u:${req.user.userId}` : `ip:${normalizeIp(req.ip)}`);

module.exports = { rateLimit, byUser, normalizeIp, createQuotaStore, DEFAULT_MAX_ENTRIES };
