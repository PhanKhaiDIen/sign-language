// Chép dữ liệu MySQL cũ (Aiven) sang TiDB Cloud. Chỉ ĐỌC từ nguồn, không sửa/xoá gì ở đó.
// Cách chạy (trong thư mục backend):  node scripts/migrate-to-tidb.js <đường dẫn file env>
// File env (để NGOÀI repo) cần: SRC_HOST SRC_PORT SRC_USER SRC_PASSWORD SRC_DB SRC_CA
//                               DST_HOST DST_PORT DST_USER DST_PASSWORD DST_DB
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const mysql = require('mysql2/promise');

// Thứ tự theo khoá ngoại: users trước. Kèm cột khoá chính để đọc keyset theo lô.
const TABLES = [
    { name: 'users', pk: ['id'] },
    { name: 'training_samples', pk: ['id'] },
    { name: 'practice_results', pk: ['id'] },
    { name: 'user_stats', pk: ['user_id'] },
    { name: 'xp_events', pk: ['id'] },
    { name: 'lesson_progress', pk: ['user_id', 'lesson_id'] },
    { name: 'user_achievements', pk: ['user_id', 'achievement_id'] },
];
const BATCH = 500;

async function connect(env, prefix, ssl) {
    const conn = await mysql.createConnection({
        host: env[`${prefix}_HOST`],
        port: Number(env[`${prefix}_PORT`]),
        user: env[`${prefix}_USER`],
        password: env[`${prefix}_PASSWORD`],
        database: env[`${prefix}_DB`],
        ssl,
        dateStrings: true,
        multipleStatements: prefix === 'DST',
    });
    await conn.query("SET time_zone = '+00:00'"); // TIMESTAMP chép nguyên giá trị UTC, không lệch múi giờ
    return conn;
}

async function tableExists(conn, table) {
    const [rows] = await conn.query('SHOW TABLES LIKE ?', [table]);
    return rows.length > 0;
}

function serializeCell(val, isJson) {
    if (isJson && typeof val === 'object' && val !== null) {
        return JSON.stringify(val);
    }
    return val;
}

async function readBatch(src, table, cols, pk, cursor) {
    const colSql = cols.map(c => `\`${c}\``).join(', ');
    const orderSql = pk.map(c => `\`${c}\` ASC`).join(', ');

    if (!cursor) {
        const [rows] = await src.query(
            `SELECT ${colSql} FROM \`${table}\` ORDER BY ${orderSql} LIMIT ?`,
            [BATCH]
        );
        return rows;
    }
    if (pk.length === 1) {
        const [rows] = await src.query(
            `SELECT ${colSql} FROM \`${table}\` WHERE \`${pk[0]}\` > ? ORDER BY ${orderSql} LIMIT ?`,
            [cursor[0], BATCH]
        );
        return rows;
    }
    const [k1, k2] = pk;
    const [rows] = await src.query(
        `SELECT ${colSql} FROM \`${table}\`
         WHERE (\`${k1}\` > ? OR (\`${k1}\` = ? AND \`${k2}\` > ?))
         ORDER BY ${orderSql} LIMIT ?`,
        [cursor[0], cursor[0], cursor[1], BATCH]
    );
    return rows;
}

async function main() {
    const envPath = process.argv[2];
    if (!envPath) throw new Error('Thiếu đường dẫn file env. Ví dụ: node scripts/migrate-to-tidb.js ../../.migrate.env');
    const env = dotenv.parse(fs.readFileSync(envPath));
    const missing = ['SRC_HOST', 'SRC_PORT', 'SRC_USER', 'SRC_PASSWORD', 'SRC_DB', 'DST_HOST', 'DST_PORT', 'DST_USER', 'DST_PASSWORD', 'DST_DB']
        .filter(k => !env[k]);
    if (missing.length) throw new Error(`File env thiếu: ${missing.join(', ')}`);

    const srcSsl = env.SRC_SSL?.trim().toLowerCase() === 'false'
        ? undefined
        : env.SRC_CA
            ? { ca: fs.readFileSync(env.SRC_CA), rejectUnauthorized: true, minVersion: 'TLSv1.2' }
            : { rejectUnauthorized: true, minVersion: 'TLSv1.2' };
    const dstSsl = env.DST_SSL?.trim().toLowerCase() === 'false'
        ? undefined
        : { rejectUnauthorized: true, minVersion: 'TLSv1.2' };

    const src = await connect(env, 'SRC', srcSsl);
    const dst = await connect(env, 'DST', dstSsl);
    console.log('Đã kết nối Aiven (nguồn) và TiDB (đích).');

    let srcInTx = false;
    let dstInTx = false;
    try {
        const schema = fs.readFileSync(path.join(__dirname, '..', 'schema.sql'), 'utf8');
        await dst.query(schema);
        console.log('Đã tạo bảng trên TiDB (schema.sql).');

        for (const { name: table } of TABLES) {
            const [[{ n }]] = await dst.query(`SELECT COUNT(*) AS n FROM \`${table}\``);
            if (n > 0) throw new Error(`Bảng ${table} trên TiDB đã có ${n} dòng. Dừng để tránh ghi trùng; hãy dùng database trống.`);
        }

        // Snapshot nhất quán chỉ đọc trên nguồn để các bảng khoá ngoại khớp nhau tại cùng thời điểm.
        await src.query('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');
        await src.query('START TRANSACTION READ ONLY, WITH CONSISTENT SNAPSHOT');
        srcInTx = true;

        await dst.beginTransaction();
        dstInTx = true;

        const report = [];
        for (const { name: table, pk } of TABLES) {
            if (!(await tableExists(src, table))) {
                report.push([table, '—', 'không có ở nguồn']);
                continue;
            }
            const [srcCols] = await src.query(`SHOW COLUMNS FROM \`${table}\``);
            const [dstCols] = await dst.query(`SHOW COLUMNS FROM \`${table}\``);
            const keep = new Set(dstCols.map(c => c.Field));
            const cols = srcCols.map(c => c.Field).filter(c => keep.has(c));
            const jsonCols = new Set(
                srcCols
                    .filter(c => typeof c.Type === 'string' && c.Type.toLowerCase() === 'json')
                    .map(c => c.Field)
            );
            if (!pk.every(k => cols.includes(k))) {
                throw new Error(`Bảng ${table} thiếu cột khoá chính: ${pk.join(', ')}`);
            }

            const insertSql = `INSERT INTO \`${table}\` (${cols.map(c => `\`${c}\``).join(', ')}) VALUES ?`;
            let copied = 0;
            let cursor = null;

            while (true) {
                const rows = await readBatch(src, table, cols, pk, cursor);
                if (rows.length === 0) break;
                const values = rows.map(r => cols.map(c => serializeCell(r[c], jsonCols.has(c))));
                await dst.query(insertSql, [values]);
                copied += rows.length;
                const last = rows[rows.length - 1];
                cursor = pk.map(k => last[k]);
                if (rows.length < BATCH) break;
            }

            const [[{ n }]] = await dst.query(`SELECT COUNT(*) AS n FROM \`${table}\``);
            report.push([table, copied, Number(n) === copied ? `OK (${n})` : `LỆCH: TiDB có ${n}`]);
        }

        await dst.commit();
        dstInTx = false;
        await src.commit();
        srcInTx = false;

        // Khôi phục huy hiệu từ lịch sử luyện tập cũ (migration chạy lại an toàn).
        await dst.query(fs.readFileSync(path.join(__dirname, '..', 'migrations', '002_v2_gamification.sql'), 'utf8'));
        console.log('\nBảng               | Nguồn | TiDB');
        for (const [t, s, d] of report) console.log(`${t.padEnd(18)} | ${String(s).padEnd(5)} | ${d}`);
        if (report.some(r => String(r[2]).startsWith('LỆCH'))) process.exitCode = 1;
        else console.log('\nXong: dữ liệu đã chép đủ sang TiDB.');
    } catch (err) {
        if (dstInTx) await dst.rollback().catch(() => {});
        if (srcInTx) await src.rollback().catch(() => {});
        throw err;
    } finally {
        await src.end().catch(() => {});
        await dst.end().catch(() => {});
    }
}

if (require.main === module) {
    main().catch(err => {
        // Không in thông tin kết nối/mật khẩu, chỉ in lỗi.
        console.error('LỖI:', err?.code || '', err?.message || String(err));
        process.exitCode = 1;
    });
}

module.exports = { serializeCell };
