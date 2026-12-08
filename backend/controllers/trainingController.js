const pool = require('../config/db');

// 2 tay × 21 điểm × (x, y, z) — phải khớp với frontend/src/utils/handFeatures.js
const FEATURE_LENGTH = 126;

function isValidSample(s) {
  return (
    s &&
    typeof s.label === 'string' &&
    s.label.trim() !== '' &&
    Array.isArray(s.features) &&
    s.features.length === FEATURE_LENGTH &&
    s.features.every(v => typeof v === 'number' && Number.isFinite(v))
  );
}

// Lấy toàn bộ dataset (Predictor/Practice tải về để chạy KNN)
const getAllSamples = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT label, features FROM training_samples');
    const parsed = rows.map(r => ({
      label: r.label,
      features: typeof r.features === 'string' ? JSON.parse(r.features) : r.features
    }));
    res.json(parsed);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Lỗi server' });
  }
};

// Thêm nhiều mẫu cùng lúc. ?replace=true → xoá dataset cũ rồi ghi mới, trong 1 transaction
const bulkInsertSamples = async (req, res) => {
  const samples = req.body;
  const replace = req.query.replace === 'true';

  if (!Array.isArray(samples) || samples.length === 0) {
    return res.status(400).json({ message: 'Dữ liệu không hợp lệ' });
  }
  const badIndex = samples.findIndex(s => !isValidSample(s));
  if (badIndex !== -1) {
    return res.status(400).json({
      message: `Mẫu thứ ${badIndex + 1} không hợp lệ (cần label và ${FEATURE_LENGTH} số features)`
    });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    if (replace) await conn.query('DELETE FROM training_samples');
    const values = samples.map(s => [s.label.trim(), JSON.stringify(s.features)]);
    await conn.query('INSERT INTO training_samples (label, features) VALUES ?', [values]);
    await conn.commit();
    res.status(201).json({
      message: replace
        ? `Đã ghi đè dataset trên server bằng ${samples.length} mẫu`
        : `Đã thêm ${samples.length} mẫu lên server`
    });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ message: 'Lỗi server' });
  } finally {
    conn.release();
  }
};

// Xóa toàn bộ dataset
const clearAllSamples = async (req, res) => {
  try {
    await pool.query('DELETE FROM training_samples');
    res.json({ message: 'Đã xóa toàn bộ dataset trên server' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Lỗi server' });
  }
};

module.exports = { getAllSamples, bulkInsertSamples, clearAllSamples };
