const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config();

// DB cloud (Aiven, TiDB...) bắt buộc SSL: đặt DB_SSL=true và để file CA ở backend/ca.pem
// (hoặc chỉ đường dẫn khác bằng DB_SSL_CA). DB local thì bỏ trống DB_SSL.
function buildSsl() {
    if (process.env.DB_SSL !== 'true') return undefined;
    // DB có chứng chỉ công khai (TiDB Cloud...): dùng kho CA của hệ thống, không cần file ca.pem trên server deploy.
    if (process.env.DB_SSL_CA === 'system') return { rejectUnauthorized: true, minVersion: 'TLSv1.2' };
    const caPath = process.env.DB_SSL_CA || path.join(__dirname, '..', 'ca.pem');
    if (fs.existsSync(caPath)) {
        return { ca: fs.readFileSync(caPath), rejectUnauthorized: true };
    }
    throw new Error(`[db] DB_SSL=true requires a CA certificate at ${caPath} (set DB_SSL_CA)`);
}

const missing = ['DB_HOST', 'DB_USER', 'DB_NAME'].filter(k => !process.env[k]);
if (missing.length) {
    console.error(`[db] Thiếu biến môi trường: ${missing.join(', ')} — hãy tạo backend/.env (xem .env.example)`);
}

const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: buildSsl(),
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// Lỗi kết nối (ECONNREFUSED...) thường có err.message rỗng → lấy code để log/hiển thị
function describeDbError(err) {
    return err.message || err.code || err.errors?.[0]?.code || String(err);
}

module.exports = pool;
module.exports.describeDbError = describeDbError;
