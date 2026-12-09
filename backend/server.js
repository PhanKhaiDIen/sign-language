const express = require('express');
const cors = require('cors');
require('dotenv').config();

const jwtSecret = process.env.JWT_SECRET?.trim();
if (process.env.NODE_ENV === 'production' && (!jwtSecret || jwtSecret === 'doi-thanh-chuoi-ngau-nhien-dai')) {
  throw new Error('[auth] Production requires a JWT_SECRET different from the example value');
}
const pool = require('./config/db');
const authRoutes = require('./routes/auth');
const trainingRoutes = require('./routes/training');
const practiceRoutes = require('./routes/practice');
const gamificationRoutes = require('./routes/gamification');
const chatRoutes = require('./routes/chat');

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
app.use('/api/chat', chatRoutes);
app.use('/api', gamificationRoutes);

app.use('/api', (req, res) => res.status(404).json({ message: 'Không tìm thấy API' }));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.status === 401) return res.status(401).json({ message: err.message });
  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
    return res.status(err.status).json({ message: 'Dữ liệu JSON không hợp lệ' });
  }
  console.error('[api]', pool.describeDbError(err));
  return res.status(500).json({ message: 'Lỗi server' });
});

const PORT = process.env.PORT || 5000;
if (!jwtSecret) {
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
