const pool = require('./db');

const RETRYABLE_CODES = new Set(['ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT']);
const RETRYABLE_ERRNOS = new Set([1213, 1205, 9007]);
const DEFAULT_MAX_ATTEMPTS = 3;
const DEFAULT_BASE_DELAY_MS = 25;

function isRetryableTransactionError(err) {
    if (!err) return false;
    return RETRYABLE_CODES.has(err.code) || RETRYABLE_ERRNOS.has(err.errno);
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function runOnce(work) {
    const conn = await pool.getConnection();
    let reusable = true;
    try {
        await conn.beginTransaction();
        const result = await work(conn);
        await conn.commit();
        return result;
    } catch (err) {
        try {
            await conn.rollback();
        } catch (rollbackError) {
            // A connection with unknown transaction state must leave the pool.
            reusable = false;
            conn.destroy();
            console.error('[db rollback]', pool.describeDbError(rollbackError));
        }
        throw err;
    } finally {
        if (reusable) conn.release();
    }
}

async function inTransaction(work, options = {}) {
    const maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
    const baseDelayMs = options.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            return await runOnce(work);
        } catch (err) {
            if (!isRetryableTransactionError(err) || attempt >= maxAttempts) {
                throw err;
            }
            const jitter = Math.floor(Math.random() * baseDelayMs);
            await sleep(baseDelayMs * attempt + jitter);
        }
    }
}

module.exports = { inTransaction, isRetryableTransactionError };
