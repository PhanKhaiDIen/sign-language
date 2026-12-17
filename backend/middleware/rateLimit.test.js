const test = require('node:test');
const assert = require('node:assert/strict');
const { rateLimit, byUser, normalizeIp, createQuotaStore } = require('./rateLimit');

function call(mw, ip, extra = {}) {
    let status = 200;
    let nextCalled = false;
    let retryAfter = null;
    const res = {
        set(name, value) { if (name === 'Retry-After') retryAfter = value; },
        status(s) { status = s; return this; },
        json() { return this; },
    };
    mw({ ip, ...extra }, res, () => { nextCalled = true; });
    return { status: nextCalled ? 200 : status, retryAfter };
}

test('chặn khi vượt giới hạn, mỗi IP đếm riêng', () => {
    const mw = rateLimit({ windowMs: 60_000, max: 2 });
    assert.deepEqual([call(mw, 'a').status, call(mw, 'a').status, call(mw, 'a').status], [200, 200, 429]);
    assert.equal(call(mw, 'b').status, 200);
});

test('mở lại sau khi hết khoảng thời gian', async () => {
    const mw = rateLimit({ windowMs: 20, max: 1 });
    assert.equal(call(mw, 'a').status, 200);
    assert.equal(call(mw, 'a').status, 429);
    await new Promise(r => setTimeout(r, 30));
    assert.equal(call(mw, 'a').status, 200);
});

test('giới hạn theo tài khoản khi truyền key byUser và fallback an toàn khi thiếu req.user', () => {
    const limit = rateLimit({ windowMs: 60_000, max: 1, key: byUser });
    assert.equal(call(limit, '1.2.3.4', { user: { userId: 1 } }).status, 200);
    assert.equal(call(limit, '1.2.3.4', { user: { userId: 1 } }).status, 429);
    assert.equal(call(limit, '1.2.3.4', { user: { userId: 2 } }).status, 200);
    // Missing req.user should not throw — falls back safely to normalized IP
    assert.equal(byUser({ ip: '::ffff:10.0.0.5' }), 'ip:10.0.0.5');
    assert.equal(call(limit, '::ffff:10.0.0.5').status, 200);
    assert.equal(call(limit, '10.0.0.5').status, 429);
});

test('normalizeIp chuẩn hoá IPv6 theo /64 và IPv4-mapped ::ffff:', () => {
    assert.equal(normalizeIp('127.0.0.1'), '127.0.0.1');
    assert.equal(normalizeIp('::ffff:127.0.0.1'), '127.0.0.1');
    assert.equal(normalizeIp('::FFFF:192.168.1.9'), '192.168.1.9');
    assert.equal(normalizeIp('::ffff:c0a8:0109'), '192.168.1.9');
    assert.equal(normalizeIp('2001:db8:85a3:0:0:8a2e:370:7334'), '2001:0db8:85a3:0000::/64');
    assert.equal(normalizeIp('2001:0DB8:85a3::1'), '2001:0db8:85a3:0000::/64');
    assert.equal(normalizeIp('fe80::1%eth0'), 'fe80:0000:0000:0000::/64');
    assert.equal(normalizeIp(undefined), 'unknown');

    // Hai địa chỉ IPv6 cùng /64 dùng chung giới hạn
    const mw = rateLimit({ windowMs: 60_000, max: 1 });
    assert.equal(call(mw, '2001:db8:abcd:1::1').status, 200);
    assert.equal(call(mw, '2001:db8:abcd:1::dead:beef').status, 429);
    assert.equal(call(mw, '2001:db8:abcd:2::1').status, 200);
});

test('giới hạn kích thước LRU maxEntries và hỗ trợ hoàn quota khi lỗi upstream', () => {
    const store = createQuotaStore({ windowMs: 60_000, max: 2, maxEntries: 3 });
    assert.equal(store.consume('k1').allowed, true);
    assert.equal(store.consume('k2').allowed, true);
    assert.equal(store.consume('k3').allowed, true);
    // Làm mới k1 để k2 trở thành ít dùng nhất
    assert.equal(store.consume('k1').allowed, true);
    assert.equal(store.consume('k4').allowed, true);
    assert.equal(store.size, 3);
    // k1 vẫn bị giữ (count=2 -> lần 3 bị chặn), k2 đã bị loại (bắt đầu lại count=1)
    assert.equal(store.consume('k1').allowed, false);
    assert.equal(store.consume('k2').allowed, true);

    // Hoàn quota khi upstream lỗi
    store.refund('k1');
    assert.equal(store.consume('k1').allowed, false); // count was 3 -> refunded to 2 -> next is 3
    store.refund('k1');
    store.refund('k1');
    assert.equal(store.consume('k1').allowed, true); // count was 1 -> next is 2 (<= 2)
});
