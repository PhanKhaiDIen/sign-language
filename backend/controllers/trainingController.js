const crypto = require('node:crypto');
const pool = require('../config/db');
const { inTransaction } = require('../config/transaction');

// 2 tay × 21 điểm × (x, y, z) — phải khớp với frontend/src/utils/handFeatures.js
const FEATURE_LENGTH = 126;
const MAX_LABEL_LENGTH = 50;
const INSERT_BATCH_SIZE = 300;

let samplesCache = null; // { json, etag }
let samplesLoadPromise = null;
let cacheVersion = 0;

function invalidateSamplesCache() {
  cacheVersion += 1;
  samplesCache = null;
  samplesLoadPromise = null;
}

function computeEtag(json) {
  const digest = crypto.createHash('sha256').update(json).digest('base64url').slice(0, 27);
  return `"${digest}"`;
}

function matchesIfNoneMatch(headerValue, etag) {
  if (typeof headerValue !== 'string' || !headerValue.trim()) return false;
  if (headerValue.trim() === '*') return true;
  const bareTarget = etag.replace(/^W\//, '');
  return headerValue
    .split(',')
    .map(tag => tag.trim().replace(/^W\//, ''))
    .some(tag => tag === bareTarget);
}

async function loadSamplesCached() {
  if (samplesCache) return samplesCache;
  if (samplesLoadPromise) return samplesLoadPromise;

  const version = cacheVersion;
  const promise = (async () => {
    const [rows] = await pool.query('SELECT label, features FROM training_samples');
    const parsed = rows.map(r => ({
      label: r.label,
      features: typeof r.features === 'string' ? JSON.parse(r.features) : r.features,
    }));
    const json = JSON.stringify(parsed);
    const entry = { json, etag: computeEtag(json) };
    if (version === cacheVersion) {
      samplesCache = entry;
    }
    return entry;
  })().finally(() => {
    if (samplesLoadPromise === promise) {
      samplesLoadPromise = null;
    }
  });

  samplesLoadPromise = promise;
  return promise;
}

function isValidSample(s) {
  if (!s || typeof s !== 'object' || typeof s.label !== 'string') return false;
  const label = s.label.trim();
  if (!label || [...label].length > MAX_LABEL_LENGTH) return false;
  return (
    Array.isArray(s.features) &&
    s.features.length === FEATURE_LENGTH &&
    s.features.every(v => typeof v === 'number' && Number.isFinite(v)) &&
    s.features.some(v => v !== 0)
  );
}

// Lấy toàn bộ dataset (Predictor/Practice tải về để chạy KNN)
const getAllSamples = async (req, res) => {
  try {
    const cached = await loadSamplesCached();
    res.set('ETag', cached.etag);
    res.set('Cache-Control', 'public, no-cache');
    if (matchesIfNoneMatch(req.headers['if-none-match'], cached.etag)) {
      return res.status(304).end();
    }
    return res.type('application/json').send(cached.json);
  } catch (err) {
    console.error('[training]', pool.describeDbError(err));
    return res.status(500).json({ message: 'Lỗi server' });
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
      message: `Mẫu thứ ${badIndex + 1} không hợp lệ (cần label tối đa ${MAX_LABEL_LENGTH} ký tự và ${FEATURE_LENGTH} số features khác 0)`
    });
  }

  try {
    await inTransaction(async conn => {
      if (replace) await conn.query('DELETE FROM training_samples');
      for (let i = 0; i < samples.length; i += INSERT_BATCH_SIZE) {
        const values = samples
          .slice(i, i + INSERT_BATCH_SIZE)
          .map(s => [s.label.trim(), JSON.stringify(s.features)]);
        await conn.query('INSERT INTO training_samples (label, features) VALUES ?', [values]);
      }
    });
    invalidateSamplesCache();
    return res.status(201).json({
      message: replace
        ? `Đã ghi đè dataset trên server bằng ${samples.length} mẫu`
        : `Đã thêm ${samples.length} mẫu lên server`
    });
  } catch (err) {
    console.error('[training]', pool.describeDbError(err));
    return res.status(500).json({ message: 'Lỗi server' });
  }
};

// Xóa toàn bộ dataset
const clearAllSamples = async (req, res) => {
  try {
    await pool.query('DELETE FROM training_samples');
    invalidateSamplesCache();
    return res.json({ message: 'Đã xóa toàn bộ dataset trên server' });
  } catch (err) {
    console.error('[training]', pool.describeDbError(err));
    return res.status(500).json({ message: 'Lỗi server' });
  }
};

module.exports = {
  getAllSamples,
  bulkInsertSamples,
  clearAllSamples,
  isValidSample,
  invalidateSamplesCache,
  INSERT_BATCH_SIZE,
};
