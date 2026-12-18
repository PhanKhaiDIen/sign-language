const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');

const pool = require('./config/db');
const { signToken } = require('./config/auth');
const { app, parseTrustProxy, parseCorsOrigin, clearHealthCache } = require('./server');
const { register, login, normalizeEmail, normalizeUsername, isValidPassword } = require('./controllers/authController');
const {
    createPracticeResult,
    getPracticeStats,
    normalizePracticeLabel,
    isValidDistance,
} = require('./controllers/practiceController');
const {
    getAllSamples,
    bulkInsertSamples,
    clearAllSamples,
    isValidSample,
    invalidateSamplesCache,
} = require('./controllers/trainingController');
const {
    getSummary,
    awardXp,
    completeLesson,
    weeklyLeaderboard,
    clearLeaderboardCache,
} = require('./services/gamification');
const chatRoutes = require('./routes/chat');
const { isValidSeedSample } = require('./scripts/setup-tidb');
const { serializeCell } = require('./scripts/migrate-to-tidb');

const TEST_JWT_SECRET = 'test-secret-with-at-least-32-characters-0001';

function mockRes() {
    const res = {
        statusCode: 200,
        headers: {},
        body: undefined,
        ended: false,
        set(k, v) { this.headers[k.toLowerCase()] = v; return this; },
        type(v) { this.headers['content-type'] = v; return this; },
        status(code) { this.statusCode = code; return this; },
        json(data) { this.body = data; this.ended = true; return this; },
        send(data) { this.body = data; this.ended = true; return this; },
        end() { this.ended = true; return this; },
    };
    return res;
}

async function withServer(fn) {
    const server = await new Promise(resolve => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const { port } = server.address();
    try {
        await fn(`http://127.0.0.1:${port}`);
    } finally {
        server.closeIdleConnections?.();
        await new Promise(resolve => server.close(resolve));
    }
}

test('parseTrustProxy and parseCorsOrigin normalize env settings cleanly', () => {
    assert.equal(parseTrustProxy(undefined), undefined);
    assert.equal(parseTrustProxy('   '), undefined);
    assert.equal(parseTrustProxy('true'), true);
    assert.equal(parseTrustProxy('TRUE'), true);
    assert.equal(parseTrustProxy('false'), false);
    assert.equal(parseTrustProxy('0'), 0);
    assert.equal(parseTrustProxy('1'), 1);
    assert.equal(parseTrustProxy('loopback'), 'loopback');

    assert.deepEqual(
        parseCorsOrigin(' https://a.example.com/ , https://b.example.com/// , '),
        ['https://a.example.com', 'https://b.example.com']
    );
    const fallback = parseCorsOrigin('  , ');
    assert.equal(Array.isArray(fallback), true);
    assert.equal(fallback[0] instanceof RegExp, true);
});

test('authController normalizes email/username, enforces password rules, and equalizes login timing', async t => {
    assert.equal(normalizeEmail('  Alice@Example.COM '), 'alice@example.com');
    assert.equal(normalizeUsername('  Alice  '), 'Alice');
    assert.equal(normalizeUsername('Bad\nName'), null);
    assert.equal(normalizeUsername('Bad\x00Name'), null);
    assert.equal(isValidPassword('        '), false);
    assert.equal(isValidPassword('a'.repeat(73)), false);
    assert.equal(isValidPassword('validpass'), true);

    // Register rejects < 8 chars and whitespace-only passwords
    const rShort = mockRes();
    await register({ body: { username: 'Alice', email: 'a@b.com', password: '1234567' } }, rShort);
    assert.equal(rShort.statusCode, 400);

    const rBlank = mockRes();
    await register({ body: { username: 'Alice', email: 'a@b.com', password: '        ' } }, rBlank);
    assert.equal(rBlank.statusCode, 400);

    // Login runs bcrypt.compare even when user does not exist
    let compareCalls = 0;
    t.mock.method(pool, 'query', async () => [[]]);
    t.mock.method(bcrypt, 'compare', async () => {
        compareCalls += 1;
        return false;
    });
    const rMissing = mockRes();
    await login({ body: { email: '  NOPE@Example.COM ', password: 'somepassword' } }, rMissing);
    assert.equal(rMissing.statusCode, 401);
    assert.equal(compareCalls, 1);
});

test('practiceController validates labels/distance and coerces numeric stats', async t => {
    assert.equal(normalizePracticeLabel(' a '), 'A');
    assert.equal(normalizePracticeLabel('space'), 'SPACE');
    assert.equal(normalizePracticeLabel('invalid-label'), null);
    assert.equal(isValidDistance(null), true);
    assert.equal(isValidDistance(0), true);
    assert.equal(isValidDistance(1000), true);
    assert.equal(isValidDistance(-0.1), false);
    assert.equal(isValidDistance(1000.1), false);
    assert.equal(isValidDistance('0.5'), false);

    const rBadDist = mockRes();
    await createPracticeResult({
        user: { userId: 1 },
        body: { targetLabel: 'A', predictedLabel: 'A', isCorrect: true, distance: 1500 },
    }, rBadDist);
    assert.equal(rBadDist.statusCode, 400);

    let call = 0;
    t.mock.method(pool, 'query', async () => {
        call += 1;
        if (call === 1) return [[{ attempts: '5', correct: '4', accuracy: '80', avgDistance: '0.4123' }]];
        if (call === 2) return [[{ targetLabel: 'A', attempts: '5', correct: '4', accuracy: '80' }]];
        return [[{ targetLabel: 'A', predictedLabel: 'A', isCorrect: 1, distance: '0.35', createdAt: '2026-01-01' }]];
    });
    const rStats = mockRes();
    await getPracticeStats({ user: { userId: 1 } }, rStats);
    assert.equal(rStats.statusCode, 200);
    assert.strictEqual(rStats.body.summary.avgDistance, 0.4123);
    assert.deepEqual(rStats.body.byLabel, [{ targetLabel: 'A', attempts: 5, correct: 4, accuracy: 80 }]);
    assert.strictEqual(rStats.body.recent[0].distance, 0.35);
    assert.strictEqual(rStats.body.recent[0].isCorrect, true);
});

test('trainingController validates samples, chunks bulk inserts by 300, and caches ETag', async t => {
    const goodFeatures = Array(126).fill(0);
    goodFeatures[0] = 0.25;
    assert.equal(isValidSample({ label: 'A', features: goodFeatures }), true);
    assert.equal(isValidSample({ label: 'A', features: Array(126).fill(0) }), false); // all-zero rejected
    assert.equal(isValidSample({ label: 'x'.repeat(51), features: goodFeatures }), false); // > 50 chars rejected

    // ETag cache & 304 Not Modified
    invalidateSamplesCache();
    let selectCount = 0;
    t.mock.method(pool, 'query', async sql => {
        if (sql.startsWith('SELECT')) {
            selectCount += 1;
            return [[{ label: 'A', features: goodFeatures }]];
        }
        return [{}];
    });
    const r1 = mockRes();
    await getAllSamples({ headers: {} }, r1);
    assert.equal(r1.statusCode, 200);
    assert.ok(r1.headers.etag);
    const r2 = mockRes();
    await getAllSamples({ headers: { 'if-none-match': r1.headers.etag } }, r2);
    assert.equal(r2.statusCode, 304);
    assert.equal(selectCount, 1);

    // Bulk insert chunks 650 samples into 3 batches (300, 300, 50) and invalidates cache
    const insertBatchSizes = [];
    t.mock.method(pool, 'getConnection', async () => ({
        beginTransaction: async () => {},
        query: async (sql, params) => {
            if (sql.startsWith('INSERT INTO training_samples')) {
                insertBatchSizes.push(params[0].length);
            }
            return [{}];
        },
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
    }));
    const bulkSamples = Array.from({ length: 650 }, () => ({ label: 'A', features: goodFeatures }));
    const rBulk = mockRes();
    await bulkInsertSamples({ body: bulkSamples, query: { replace: 'true' } }, rBulk);
    assert.equal(rBulk.statusCode, 201);
    assert.deepEqual(insertBatchSizes, [300, 300, 50]);

    // After invalidation, next GET reloads from DB
    const r3 = mockRes();
    await getAllSamples({ headers: {} }, r3);
    assert.equal(selectCount, 2);

    // Clear invalidates cache too
    const rClear = mockRes();
    await clearAllSamples({}, rClear);
    assert.equal(rClear.statusCode, 200);
    const r4 = mockRes();
    await getAllSamples({ headers: {} }, r4);
    assert.equal(selectCount, 3);
});

test('gamification getSummary avoids FOR UPDATE, awardXp skips 0-XP rows & checks all 26 letters, leaderboard caches 30s', async t => {
    const queries = [];
    t.mock.method(pool, 'query', async sql => {
        queries.push(sql);
        if (sql.includes('FROM users WHERE id = ?')) return [[{ id: 1 }]];
        if (sql.includes('FROM user_stats')) return [[{ xp: 50, streak_current: 1, streak_best: 1, lastActiveDate: '2026-01-01', daily_goal: 20 }]];
        if (sql.includes('FROM xp_events')) return [[{ xp: 10 }]];
        if (sql.includes('FROM user_achievements')) return [[]];
        if (sql.includes('FROM lesson_progress')) return [[]];
        return [[]];
    });
    const summary = await getSummary(1);
    assert.equal(summary.xp, 50);
    assert.equal(queries.some(q => /FOR UPDATE/i.test(q)), false);

    // awardXp: when daily cap (500) is reached -> amount=0 -> NO INSERT INTO xp_events;
    // when alphabet_complete is already unlocked -> NO practice_results scan!
    const txQueries = [];
    const mockDb = {
        async query(sql) {
            txQueries.push(sql);
            if (sql.includes('FROM user_stats')) return [[{ xp: 500, streak_current: 2, streak_best: 2, lastActiveDate: '2026-01-02', daily_goal: 20 }]];
            if (sql.includes('FROM xp_events')) return [[{ xp: 500 }]];
            if (sql.includes('SELECT achievement_id FROM user_achievements')) return [[{ achievement_id: 'alphabet_complete' }, { achievement_id: 'first_sign' }]];
            return [[]];
        },
    };
    const resZero = await awardXp(mockDb, 1, new Date('2026-01-02T05:00:00Z'), { amount: 10, source: 'practice' });
    assert.equal(resZero.xpGained, 0);
    assert.equal(txQueries.some(q => q.includes('INSERT INTO xp_events')), false);
    assert.equal(txQueries.some(q => q.includes('FROM practice_results')), false);

    // When alphabet_complete NOT unlocked, query checks all 26 A–Z letters (including J & Z)
    let scannedSql = '';
    const mockDb2 = {
        async query(sql) {
            if (sql.includes('FROM user_stats')) return [[{ xp: 100, streak_current: 1, streak_best: 1, lastActiveDate: '2026-01-02', daily_goal: 20 }]];
            if (sql.includes('FROM xp_events')) return [[{ xp: 0 }]];
            if (sql.includes('SELECT achievement_id FROM user_achievements')) return [[]];
            if (sql.includes('FROM practice_results')) {
                scannedSql = sql;
                return [[{ letters: 26 }]];
            }
            return [[]];
        },
    };
    const resAlpha = await awardXp(mockDb2, 1, new Date('2026-01-02T05:00:00Z'), { amount: 10, source: 'practice' });
    assert.match(scannedSql, /BETWEEN 65 AND 90/);
    assert.equal(/NOT IN \('J', 'Z'\)/.test(scannedSql), false);
    assert.ok(resAlpha.newAchievements.includes('alphabet_complete'));

    // completeLesson: 0 stars awards 0 XP and does not overwrite existing lesson_progress
    const lessonQueries = [];
    t.mock.method(pool, 'getConnection', async () => ({
        beginTransaction: async () => {},
        query: async sql => {
            lessonQueries.push(sql);
            if (sql.includes('FROM users WHERE id = ? FOR UPDATE')) return [[{ id: 1 }]];
            if (sql.includes('SELECT stars FROM lesson_progress')) return [[{ stars: 2 }]];
            if (sql.includes('FROM user_stats')) return [[{ xp: 50, streak_current: 1, streak_best: 1, lastActiveDate: '2026-01-02', daily_goal: 20 }]];
            if (sql.includes('FROM xp_events')) return [[{ xp: 0 }]];
            return [[]];
        },
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
    }));
    const zeroLesson = await completeLesson(1, 'a-e-letters', 0, 8);
    assert.equal(zeroLesson.xpGained, 0);
    assert.equal(lessonQueries.some(q => q.includes('INSERT INTO xp_events')), false);
    assert.equal(lessonQueries.some(q => q.includes('UPDATE lesson_progress')), false);

    // weeklyLeaderboard caches for 30 seconds
    clearLeaderboardCache();
    let lbQueries = 0;
    t.mock.method(pool, 'query', async () => {
        lbQueries += 1;
        return [[{ username: 'alice', xp: '120' }]];
    });
    const t0 = new Date('2026-01-05T10:00:00Z');
    const lb1 = await weeklyLeaderboard(t0);
    const lb2 = await weeklyLeaderboard(new Date(t0.getTime() + 10_000));
    const lb3 = await weeklyLeaderboard(new Date(t0.getTime() + 31_000));
    assert.equal(lbQueries, 2);
    assert.deepEqual(lb1.entries, [{ rank: 1, username: 'alice', xp: 120 }]);
    assert.deepEqual(lb2, lb1);
    assert.deepEqual(lb3, lb1);
});

test('server HTTP: headers, health 3s cache, 64kb vs 10mb limit, 413 vs 400, and chat quota protection', async t => {
    const prevSecret = process.env.JWT_SECRET;
    const prevGeminiKey = process.env.GEMINI_API_KEY;
    const prevGeminiModel = process.env.GEMINI_MODEL;
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.GEMINI_API_KEY = 'fake-gemini-key';
    process.env.GEMINI_MODEL = 'models/gemini-2.5-flash-lite';
    clearHealthCache();
    chatRoutes._dailyQuota.clear();

    let healthDbCalls = 0;
    let activeUserExists = true;
    t.mock.method(pool, 'query', async sql => {
        if (sql.includes('SELECT 1 + 1')) {
            healthDbCalls += 1;
            return [[{ result: 2 }]];
        }
        if (sql.includes('SELECT id FROM users WHERE id = ?')) {
            return [activeUserExists ? [{ id: 42 }] : []];
        }
        if (sql.includes('SELECT role FROM users WHERE id = ?')) {
            return [[{ role: 'admin' }]];
        }
        return [[]];
    });
    t.mock.method(pool, 'getConnection', async () => ({
        beginTransaction: async () => {},
        query: async () => [{}],
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
    }));

    const realFetch = global.fetch;
    const fetchUrls = [];
    let fetchMode = 'ok';
    t.mock.method(console, 'error', () => {});
    t.mock.method(global, 'fetch', async (url, init) => {
        const strUrl = String(url);
        if (strUrl.startsWith('http://127.0.0.1:')) {
            return realFetch(url, init);
        }
        fetchUrls.push(strUrl);
        if (fetchMode === '502') {
            return new Response('upstream err', { status: 500 });
        }
        return new Response(JSON.stringify({
            candidates: [{
                content: {
                    parts: [
                        { text: 'secret thinking', thought: true },
                        { text: 'Hold thumb beside fist.' },
                    ],
                },
            }],
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });

    try {
        await withServer(async base => {
            // Health cache + helmet headers + no x-powered-by
            const h1 = await fetch(`${base}/api/health`);
            assert.equal(h1.status, 200);
            assert.equal(h1.headers.get('x-powered-by'), null);
            assert.equal(h1.headers.get('x-content-type-options'), 'nosniff');
            const h2 = await fetch(`${base}/api/health`);
            assert.equal(h2.status, 200);
            assert.equal(healthDbCalls, 1);

            // Invalid JSON -> 400
            const badJson = await fetch(`${base}/api/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: '{broken',
            });
            assert.equal(badJson.status, 400);
            assert.deepEqual(await badJson.json(), { message: 'Dữ liệu JSON không hợp lệ' });

            // >64kb JSON on regular endpoint -> 413
            const tooLarge = await fetch(`${base}/api/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: 'a@b.com', password: 'x'.repeat(70_000) }),
            });
            assert.equal(tooLarge.status, 413);
            assert.deepEqual(await tooLarge.json(), { message: 'Dữ liệu quá lớn' });

            // Unauthenticated >64kb POST to /api/training-samples/bulk hits verifyToken BEFORE body parser -> 401
            const unauthBulk = await fetch(`${base}/api/training-samples/bulk`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify([{ label: 'A', pad: 'x'.repeat(80_000) }]),
            });
            assert.equal(unauthBulk.status, 401);

            // Authenticated admin >64kb POST to /api/training-samples/bulk succeeds via route-level 10mb parser -> 201
            const adminToken = signToken({ userId: 1, username: 'admin', role: 'admin' });
            const feat = Array(126).fill(0.1);
            const largeValidBulk = Array.from({ length: 150 }, () => ({ label: 'A', features: feat }));
            assert.ok(Buffer.byteLength(JSON.stringify(largeValidBulk)) > 65_536);
            const adminBulk = await fetch(`${base}/api/training-samples/bulk`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
                body: JSON.stringify(largeValidBulk),
            });
            assert.equal(adminBulk.status, 201);

            // Lesson allowlist rejects invalid lessonId and total=0
            const token = signToken({ userId: 42, username: 'tester', role: 'user' });
            const badLesson = await fetch(`${base}/api/lessons/not-real-lesson/complete`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ correct: 5, total: 5 }),
            });
            assert.equal(badLesson.status, 400);

            const zeroLesson = await fetch(`${base}/api/lessons/a-e-letters/complete`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ correct: 0, total: 0 }),
            });
            assert.equal(zeroLesson.status, 400);

            // Chat: invalid request (400) does NOT burn daily quota
            const cBad = await fetch(`${base}/api/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ messages: [] }),
            });
            assert.equal(cBad.status, 400);
            assert.equal(chatRoutes._dailyQuota.size, 0);

            // Chat: upstream 502 refunds daily quota (count returns to 0)
            fetchMode = '502';
            const c502 = await fetch(`${base}/api/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ messages: [{ role: 'user', content: 'How to sign A?' }] }),
            });
            assert.equal(c502.status, 502);
            const peekAfterRefund = chatRoutes._dailyQuota.consume('u:42');
            assert.equal(peekAfterRefund.count, 1);
            chatRoutes._dailyQuota.refund('u:42');

            // Chat: valid call filters thought part and strips models/ prefix from GEMINI_MODEL
            fetchMode = 'ok';
            const cOk = await fetch(`${base}/api/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ messages: [{ role: 'user', content: 'How to sign A?' }] }),
            });
            assert.equal(cOk.status, 200);
            assert.deepEqual(await cOk.json(), { reply: 'Hold thumb beside fist.' });
            assert.ok(fetchUrls.every(u => u.includes('/models/gemini-2.5-flash-lite:generateContent')));

            // Chat: deleted user is rejected with 401 by requireActiveUser
            activeUserExists = false;
            const cDeleted = await fetch(`${base}/api/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ messages: [{ role: 'user', content: 'Hi' }] }),
            });
            assert.equal(cDeleted.status, 401);
        });
    } finally {
        if (prevSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = prevSecret;
        if (prevGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = prevGeminiKey;
        if (prevGeminiModel === undefined) delete process.env.GEMINI_MODEL;
        else process.env.GEMINI_MODEL = prevGeminiModel;
    }
});

test('migration and setup script helpers validate seed samples and serialize JSON safely', () => {
    const validFeatures = Array(126).fill(0.5);
    assert.equal(isValidSeedSample({ label: 'A', features: validFeatures }), true);
    assert.equal(isValidSeedSample({ label: 'x'.repeat(51), features: validFeatures }), false);
    assert.equal(isValidSeedSample({ label: '   ', features: validFeatures }), false);

    assert.equal(serializeCell({ a: 1 }, true), '{"a":1}');
    assert.equal(serializeCell([1, 2], true), '[1,2]');
    assert.equal(serializeCell('[1,2]', true), '[1,2]');
    assert.equal(serializeCell(null, true), null);
    assert.equal(serializeCell('plain', false), 'plain');
});
