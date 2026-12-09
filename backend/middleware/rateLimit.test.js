const test = require('node:test');
const assert = require('node:assert');
const { rateLimit } = require('./rateLimit');

function call(mw, ip) {
    let status = 200;
    let nextCalled = false;
    const res = {
        set() {},
        status(s) { status = s; return this; },
        json() { return this; },
    };
    mw({ ip }, res, () => { nextCalled = true; });
    return nextCalled ? 200 : status;
}

test('chặn khi vượt giới hạn, mỗi IP đếm riêng', () => {
    const mw = rateLimit({ windowMs: 60_000, max: 2 });
    assert.deepStrictEqual([call(mw, 'a'), call(mw, 'a'), call(mw, 'a')], [200, 200, 429]);
    assert.strictEqual(call(mw, 'b'), 200);
});

test('mở lại sau khi hết khoảng thời gian', async () => {
    const mw = rateLimit({ windowMs: 20, max: 1 });
    assert.strictEqual(call(mw, 'a'), 200);
    assert.strictEqual(call(mw, 'a'), 429);
    await new Promise(r => setTimeout(r, 30));
    assert.strictEqual(call(mw, 'a'), 200);
});

test('giới hạn theo tài khoản khi truyền key byUser', () => {
    const { rateLimit, byUser } = require('./rateLimit');
    const limit = rateLimit({ windowMs: 60_000, max: 1, key: byUser });
    const codes = [];
    const res = { set() {}, status(c) { codes.push(c); return { json() {} }; } };
    const call = (userId) => limit({ ip: 'same', user: { userId } }, res, () => codes.push(200));
    call(1); call(1); call(2);
    assert.deepEqual(codes, [200, 429, 200]);
});
