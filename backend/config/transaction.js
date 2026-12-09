const pool = require('./db');

async function inTransaction(work) {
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

module.exports = { inTransaction };
