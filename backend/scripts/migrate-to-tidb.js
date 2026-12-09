// Chép dữ liệu MySQL cũ (Aiven) sang TiDB Cloud. Chỉ ĐỌC từ nguồn, không sửa/xoá gì ở đó.
// Cách chạy (trong thư mục backend):  node scripts/migrate-to-tidb.js <đường dẫn file env>
// File env (để NGOÀI repo) cần: SRC_HOST SRC_PORT SRC_USER SRC_PASSWORD SRC_DB SRC_CA
//                               DST_HOST DST_PORT DST_USER DST_PASSWORD DST_DB
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const mysql = require('mysql2/promise');

// Thứ tự theo khoá ngoại: users trước.
const TABLES = ['users', 'training_samples', 'practice_results', 'user_stats', 'xp_events', 'lesson_progress', 'user_achievements'];
const BATCH = 500;

async function connect(env, prefix, ssl) {
    const conn = await mysql.createConnection({
        host: env[`${prefix}_HOST`], port: Number(env[`${prefix}_PORT`]), user: env[`${prefix}_USER`],
        password: env[`${prefix}_PASSWORD`], database: env[`${prefix}_DB`], ssl,
        dateStrings: true, multipleStatements: prefix === 'DST',
    });
    await conn.query("SET time_zone = '+00:00'"); // TIMESTAMP chép nguyên giá trị UTC, không lệch múi giờ
    return conn;
}

async function tableExists(conn, table) {
    const [rows] = await conn.query('SHOW TABLES LIKE ?', [table]);
    return rows.length > 0;
}

async function main() {
    const envPath = process.argv[2];
    if (!envPath) throw new Error('Thiếu đường dẫn file env. Ví dụ: node scripts/migrate-to-tidb.js ../../.migrate.env');
    const env = dotenv.parse(fs.readFileSync(envPath));
    const missing = ['SRC_HOST', 'SRC_PORT', 'SRC_USER', 'SRC_PASSWORD', 'SRC_DB', 'DST_HOST', 'DST_PORT', 'DST_USER', 'DST_PASSWORD', 'DST_DB']
        .filter(k => !env[k]);
    if (missing.length) throw new Error(`File env thiếu: ${missing.join(', ')}`);

    const srcSsl = env.SRC_CA ? { ca: fs.readFileSync(env.SRC_CA), rejectUnauthorized: true } : { rejectUnauthorized: true };
    const src = await connect(env, 'SRC', srcSsl);
    const dst = await connect(env, 'DST', { rejectUnauthorized: true, minVersion: 'TLSv1.2' });
    console.log('Đã kết nối Aiven (nguồn) và TiDB (đích).');

    try {
        const schema = fs.readFileSync(path.join(__dirname, '..', 'schema.sql'), 'utf8');
        await dst.query(schema);
        console.log('Đã tạo bảng trên TiDB (schema.sql).');

        for (const table of TABLES) {
            const [[{ n }]] = await dst.query(`SELECT COUNT(*) AS n FROM \`${table}\``);
            if (n > 0) throw new Error(`Bảng ${table} trên TiDB đã có ${n} dòng. Dừng để tránh ghi trùng; hãy dùng database trống.`);
        }

        const report = [];
        for (const table of TABLES) {
            if (!(await tableExists(src, table))) { report.push([table, '—', 'không có ở nguồn']); continue; }
            const [rows, fields] = await src.query(`SELECT * FROM \`${table}\``);
            const [dstCols] = await dst.query(`SHOW COLUMNS FROM \`${table}\``);
            const keep = new Set(dstCols.map(c => c.Field));
            const cols = fields.map(f => f.name).filter(c => keep.has(c));
            // mysql2 trả cột JSON dạng object → stringify lại trước khi ghi.
            const jsonCols = new Set(fields.filter(f => f.columnType === 245).map(f => f.name));
            for (let i = 0; i < rows.length; i += BATCH) {
                const values = rows.slice(i, i + BATCH).map(r => cols.map(c => (jsonCols.has(c) && r[c] !== null ? JSON.stringify(r[c]) : r[c])));
                await dst.query(`INSERT INTO \`${table}\` (${cols.map(c => `\`${c}\``).join(', ')}) VALUES ?`, [values]);
            }
            const [[{ n }]] = await dst.query(`SELECT COUNT(*) AS n FROM \`${table}\``);
            report.push([table, rows.length, n === rows.length ? `OK (${n})` : `LỆCH: TiDB có ${n}`]);
        }

        // Khôi phục huy hiệu từ lịch sử luyện tập cũ (migration chạy lại an toàn).
        await dst.query(fs.readFileSync(path.join(__dirname, '..', 'migrations', '002_v2_gamification.sql'), 'utf8'));
        console.log('\nBảng               | Nguồn | TiDB');
        for (const [t, s, d] of report) console.log(`${t.padEnd(18)} | ${String(s).padEnd(5)} | ${d}`);
        if (report.some(r => String(r[2]).startsWith('LỆCH'))) process.exitCode = 1;
        else console.log('\nXong: dữ liệu đã chép đủ sang TiDB.');
    } finally {
        await src.end();
        await dst.end();
    }
}

main().catch(err => {
    // Không in thông tin kết nối/mật khẩu, chỉ in lỗi.
    console.error('LỖI:', err.code || '', err.message);
    process.exitCode = 1;
});
