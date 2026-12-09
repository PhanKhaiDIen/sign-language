// Dựng database mới (TiDB Cloud hoặc MySQL): tạo bảng từ schema.sql và nạp bộ mẫu huấn luyện có sẵn trong repo.
// Cách chạy (trong thư mục backend):  node scripts/setup-tidb.js <file env có DST_HOST DST_PORT DST_USER DST_PASSWORD DST_DB>
// Chạy lại an toàn: bảng đã có thì giữ nguyên, chỉ nạp mẫu khi bảng training_samples đang trống.
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const mysql = require('mysql2/promise');

const FEATURE_LENGTH = 126;
const BATCH = 300;

async function main() {
    const envPath = process.argv[2];
    if (!envPath) throw new Error('Thiếu đường dẫn file env. Ví dụ: node scripts/setup-tidb.js ../../.migrate.env');
    const env = dotenv.parse(fs.readFileSync(envPath));
    const missing = ['DST_HOST', 'DST_PORT', 'DST_USER', 'DST_PASSWORD', 'DST_DB'].filter(k => !env[k]);
    if (missing.length) throw new Error(`File env thiếu: ${missing.join(', ')}`);

    const db = await mysql.createConnection({
        host: env.DST_HOST, port: Number(env.DST_PORT), user: env.DST_USER, password: env.DST_PASSWORD,
        database: env.DST_DB, ssl: { rejectUnauthorized: true, minVersion: 'TLSv1.2' }, multipleStatements: true,
    });
    try {
        await db.query(fs.readFileSync(path.join(__dirname, '..', 'schema.sql'), 'utf8'));
        const [tables] = await db.query('SHOW TABLES');
        console.log(`Đã tạo bảng: ${tables.map(t => Object.values(t)[0]).join(', ')}`);

        const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM training_samples');
        if (n > 0) {
            console.log(`training_samples đã có ${n} mẫu, không nạp lại.`);
            return;
        }
        const file = path.join(__dirname, '..', '..', 'frontend', 'public', 'data', 'sign_alphabet_dataset.json');
        const samples = JSON.parse(fs.readFileSync(file, 'utf8'));
        const bad = samples.findIndex(s => typeof s?.label !== 'string' || !s.label.trim()
            || !Array.isArray(s.features) || s.features.length !== FEATURE_LENGTH || !s.features.every(Number.isFinite));
        if (bad !== -1) throw new Error(`Mẫu thứ ${bad + 1} trong dataset không hợp lệ`);

        await db.beginTransaction();
        for (let i = 0; i < samples.length; i += BATCH) {
            const values = samples.slice(i, i + BATCH).map(s => [s.label.trim(), JSON.stringify(s.features)]);
            await db.query('INSERT INTO training_samples (label, features) VALUES ?', [values]);
        }
        await db.commit();
        const [[{ total }]] = await db.query('SELECT COUNT(*) AS total FROM training_samples');
        console.log(`Đã nạp ${total}/${samples.length} mẫu huấn luyện.`);
        if (total !== samples.length) process.exitCode = 1;
    } catch (err) {
        await db.rollback().catch(() => {});
        throw err;
    } finally {
        await db.end();
    }
}

main().catch(err => {
    console.error('LỖI:', err.code || '', err.message); // không in thông tin kết nối
    process.exitCode = 1;
});
