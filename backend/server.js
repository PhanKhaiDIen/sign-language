const express = require('express');
const cors = require('cors');
require('dotenv').config();
const pool = require('./config/db');
const authRoutes = require('./routes/auth');
const trainingRoutes = require('./routes/training');
const practiceRoutes = require('./routes/practice');

const app = express();
// Chỉ frontend được gọi API. CORS_ORIGIN: danh sách domain cách nhau dấu phẩy; chưa đặt thì chỉ cho localhost (dev).
const corsOrigin = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map(s => s.trim())
  : [/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
app.use(cors({ origin: corsOrigin }));
// Sau reverse proxy (Render, Nginx…) phải tin proxy thì req.ip mới là IP thật — giới hạn đăng nhập theo IP cần điều này
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);
app.use(express.json({ limit: '10mb' }));

app.get('/api/health', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT 1 + 1 AS result');
    res.json({ status: 'ok', message: 'Backend is running', db: 'connected', test: rows[0].result });
  } catch (err) {
    console.error('[health]', pool.describeDbError(err));
    res.status(500).json({ status: 'error', message: 'Database connection failed' });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/training-samples', trainingRoutes);
app.use('/api/practice', practiceRoutes);
const PORT = process.env.PORT || 5000;
if (!process.env.JWT_SECRET) {
  console.error('[auth] Thiếu JWT_SECRET trong backend/.env — đăng nhập sẽ lỗi');
}

app.listen(PORT, async () => {
  console.log(`Server running on port ${PORT}`);
  try {
    await pool.query('SELECT 1');
    console.log(`[db] Kết nối MySQL OK (${process.env.DB_HOST}/${process.env.DB_NAME})`);
  } catch (err) {
    console.error(`[db] KHÔNG kết nối được MySQL: ${pool.describeDbError(err)} — kiểm tra backend/.env`);
  }
});
