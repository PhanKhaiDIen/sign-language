const express = require('express');
const cors = require('cors');
require('dotenv').config();
const pool = require('./config/db');
const authRoutes = require('./routes/auth');
const signsRoutes = require('./routes/signs');
const trainingRoutes = require('./routes/training');
const practiceRoutes = require('./routes/practice');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

app.get('/api/health', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT 1 + 1 AS result');
    res.json({ status: 'ok', message: 'Backend is running', db: 'connected', test: rows[0].result });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Database connection failed', error: pool.describeDbError(err) });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/signs', signsRoutes);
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
