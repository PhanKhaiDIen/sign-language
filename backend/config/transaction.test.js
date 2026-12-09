const test = require('node:test');
const assert = require('node:assert/strict');
const pool = require('./db');
const { inTransaction } = require('./transaction');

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
