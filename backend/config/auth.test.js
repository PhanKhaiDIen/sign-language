const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const {
    PLACEHOLDER_JWT_SECRET,
    validateJwtSecret,
    signToken,
    verifyJwt,
} = require('./auth');
const { describeDbError, buildSsl } = require('./db');

const STRONG_SECRET = '0123456789abcdef0123456789abcdef';

test('validateJwtSecret trims secret, rejects missing/placeholder/short, and honors test/dev rules', () => {
    assert.throws(() => validateJwtSecret(undefined, { nodeEnv: 'development' }), /required/);
    assert.throws(() => validateJwtSecret('   ', { nodeEnv: 'test' }), /required/);
    assert.throws(() => validateJwtSecret(PLACEHOLDER_JWT_SECRET, { nodeEnv: 'test' }), /placeholder/);
    assert.throws(() => validateJwtSecret(`  ${PLACEHOLDER_JWT_SECRET}  `, { nodeEnv: 'development', allowDevJwt: true }), /placeholder/);
    assert.throws(() => validateJwtSecret('too-short', { nodeEnv: 'production' }), /32/);
    assert.throws(() => validateJwtSecret('too-short', { nodeEnv: 'development', allowDevJwt: false }), /32/);
    assert.throws(() => validateJwtSecret('too-short', { nodeEnv: 'production', allowDevJwt: true }), /32/);

    assert.deepEqual(
        validateJwtSecret('short-test-key', { nodeEnv: 'test' }),
        { secret: 'short-test-key', weakDevAllowed: false }
    );
    assert.deepEqual(
        validateJwtSecret('short-dev-key', { nodeEnv: 'development', allowDevJwt: true }),
        { secret: 'short-dev-key', weakDevAllowed: true }
    );
    assert.deepEqual(
        validateJwtSecret(`  ${STRONG_SECRET}  `, { nodeEnv: 'production' }),
        { secret: STRONG_SECRET, weakDevAllowed: false }
    );
});

test('signToken and verifyJwt pin HS256 and reject other algorithms', () => {
    const prev = process.env.JWT_SECRET;
    process.env.JWT_SECRET = `  ${STRONG_SECRET}  `;
    try {
        const token = signToken({ userId: 7, username: 'alice', role: 'user' });
        const decoded = verifyJwt(token);
        assert.equal(decoded.userId, 7);
        assert.equal(jwt.decode(token, { complete: true }).header.alg, 'HS256');

        const hs384 = jwt.sign({ userId: 7 }, STRONG_SECRET, { algorithm: 'HS384' });
        assert.throws(() => verifyJwt(hs384));

        const unsigned = jwt.sign({ userId: 7 }, '', { algorithm: 'none' });
        assert.throws(() => verifyJwt(unsigned));
    } finally {
        if (prev === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = prev;
    }
});

test('db helpers handle null errors and case-insensitive DB_SSL with TLS 1.2', () => {
    assert.equal(describeDbError(null), 'Unknown error');
    assert.equal(describeDbError({ code: 'ECONNREFUSED' }), 'ECONNREFUSED');
    assert.equal(describeDbError(new Error('boom')), 'boom');

    assert.equal(buildSsl({ DB_SSL: 'false' }), undefined);
    assert.equal(buildSsl({ DB_SSL: 'FALSE' }), undefined);
    assert.deepEqual(
        buildSsl({ DB_SSL: 'TRUE', DB_SSL_CA: 'SYSTEM' }),
        { rejectUnauthorized: true, minVersion: 'TLSv1.2' }
    );
});
