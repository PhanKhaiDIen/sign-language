const test = require('node:test');
const assert = require('node:assert/strict');
const pool = require('./db');
const { inTransaction, isRetryableTransactionError } = require('./transaction');

test('transaction commits before releasing the connection', async t => {
    const calls = [];
    t.mock.method(pool, 'getConnection', async () => ({
        beginTransaction: async () => calls.push('begin'),
        commit: async () => calls.push('commit'),
        release: () => calls.push('release'),
    }));
    assert.equal(await inTransaction(async () => 5), 5);
    assert.deepEqual(calls, ['begin', 'commit', 'release']);
});

test('transaction propagates acquisition errors', async t => {
    const failure = new Error('connection unavailable');
    t.mock.method(pool, 'getConnection', async () => { throw failure; });
    await assert.rejects(inTransaction(async () => assert.fail('work ran')), failure);
});

test('transaction preserves the write error and discards a connection after rollback failure', async t => {
    const failure = new Error('write failed');
    const calls = [];
    t.mock.method(console, 'error', () => {});
    t.mock.method(pool, 'getConnection', async () => ({
        beginTransaction: async () => {},
        rollback: async () => { throw new Error('rollback failed'); },
        destroy: () => calls.push('destroy'),
        release: () => calls.push('release'),
    }));
    await assert.rejects(inTransaction(async () => { throw failure; }), failure);
    assert.deepEqual(calls, ['destroy']);
});

test('transaction retries transient lock/deadlock errors and succeeds', async t => {
    let attempts = 0;
    const events = [];
    t.mock.method(pool, 'getConnection', async () => ({
        beginTransaction: async () => events.push('begin'),
        commit: async () => events.push('commit'),
        rollback: async () => events.push('rollback'),
        release: () => events.push('release'),
    }));

    const value = await inTransaction(async () => {
        attempts += 1;
        if (attempts === 1) {
            const err = new Error('Deadlock found');
            err.code = 'ER_LOCK_DEADLOCK';
            err.errno = 1213;
            throw err;
        }
        if (attempts === 2) {
            const err = new Error('TiDB write conflict');
            err.errno = 9007;
            throw err;
        }
        return 'ok';
    }, { baseDelayMs: 1 });

    assert.equal(value, 'ok');
    assert.equal(attempts, 3);
    assert.deepEqual(events, [
        'begin', 'rollback', 'release',
        'begin', 'rollback', 'release',
        'begin', 'commit', 'release',
    ]);
});

test('transaction stops retrying after maxAttempts on persistent lock timeout', async t => {
    let attempts = 0;
    const timeoutErr = Object.assign(new Error('Lock wait timeout exceeded'), {
        code: 'ER_LOCK_WAIT_TIMEOUT',
        errno: 1205,
    });
    t.mock.method(pool, 'getConnection', async () => ({
        beginTransaction: async () => {},
        rollback: async () => {},
        release: () => {},
    }));

    await assert.rejects(
        inTransaction(async () => {
            attempts += 1;
            throw timeoutErr;
        }, { maxAttempts: 3, baseDelayMs: 1 }),
        timeoutErr
    );
    assert.equal(attempts, 3);
    assert.equal(isRetryableTransactionError(timeoutErr), true);
    assert.equal(isRetryableTransactionError(new Error('other')), false);
});
