const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
require('dotenv').config();

const { validateJwtSecret } = require('./config/auth');
const pool = require('./config/db');
const { rateLimit } = require('./middleware/rateLimit');
const authRoutes = require('./routes/auth');
const trainingRoutes = require('./routes/training');
const practiceRoutes = require('./routes/practice');
const gamificationRoutes = require('./routes/gamification');
const chatRoutes = require('./routes/chat');

const HEALTH_CACHE_TTL_MS = 3_000;
const SHUTDOWN_TIMEOUT_MS = 10_000;

function parseTrustProxy(raw) {
  if (raw == null) return undefined;
  const trimmed = String(raw).trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();
  if (lower === 'true') return true;
  if (lower === 'false') return false;
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  return trimmed;
}

function parseCorsOrigin(raw) {
  if (typeof raw === 'string' && raw.trim()) {
    const origins = raw
      .split(',')
      .map(s => s.trim().replace(/\/+$/, ''))
      .filter(Boolean);
    if (origins.length > 0) return origins;
  }
  return [/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
}

let healthCache = null; // { status, body, expiresAt }
let healthInFlight = null;

function clearHealthCache() {
  healthCache = null;
  healthInFlight = null;
}

async function checkHealth(now = Date.now()) {
  if (healthCache && now < healthCache.expiresAt) {
    return healthCache;
  }
  if (healthInFlight) {
    return healthInFlight;
  }
  healthInFlight = (async () => {
    try {
      const [rows] = await pool.query('SELECT 1 + 1 AS result');
      const result = {
        status: 200,
        body: { status: 'ok', message: 'Backend is running', db: 'connected', test: rows[0].result },
        expiresAt: Date.now() + HEALTH_CACHE_TTL_MS,
      };
      healthCache = result;
      return result;
    } catch (err) {
      console.error('[health]', pool.describeDbError(err));
      const result = {
        status: 500,
        body: { status: 'error', message: 'Database connection failed' },
        expiresAt: Date.now() + HEALTH_CACHE_TTL_MS,
      };
      healthCache = result;
      return result;
    }
  })().finally(() => {
    healthInFlight = null;
  });
  return healthInFlight;
}

const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(compression());

// Chỉ frontend được gọi API. CORS_ORIGIN: danh sách domain cách nhau dấu phẩy; chưa đặt thì chỉ cho localhost (dev).
app.use(cors({ origin: parseCorsOrigin(process.env.CORS_ORIGIN) }));

// Sau reverse proxy (Render, Nginx…) phải tin proxy thì req.ip mới là IP thật — giới hạn đăng nhập theo IP cần điều này
const trustProxy = parseTrustProxy(process.env.TRUST_PROXY);
if (trustProxy !== undefined) {
  app.set('trust proxy', trustProxy);
}

// Giới hạn JSON toàn cục 64kb; riêng POST /api/training-samples/bulk sẽ parse 10mb SAU verifyToken + requireAdmin
const jsonSmall = express.json({ limit: '64kb' });
app.use((req, res, next) => {
  if (req.method === 'POST' && /^\/api\/training-samples\/bulk\/?$/i.test(req.path)) {
    return next();
  }
  return jsonSmall(req, res, next);
});

app.get('/api/health', rateLimit({ windowMs: 60_000, max: 60 }), async (req, res) => {
  const result = await checkHealth();
  return res.status(result.status).json(result.body);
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
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ message: 'Dữ liệu quá lớn' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Dữ liệu JSON không hợp lệ' });
  }
  console.error('[api]', pool.describeDbError(err));
  return res.status(500).json({ message: 'Lỗi server' });
});

function start() {
  const { weakDevAllowed } = validateJwtSecret();
  if (weakDevAllowed) {
    console.warn('[auth] CẢNH BÁO: JWT_SECRET ngắn hơn 32 ký tự (chỉ cho phép vì ALLOW_DEV_JWT=true ở môi trường dev)');
  }

  const PORT = process.env.PORT || 5000;
  const server = app.listen(PORT, async () => {
    console.log(`Server running on port ${PORT}`);
    try {
      await pool.query('SELECT 1');
      console.log(`[db] Kết nối MySQL OK (${process.env.DB_HOST}/${process.env.DB_NAME})`);
    } catch (err) {
      console.error(`[db] KHÔNG kết nối được MySQL: ${pool.describeDbError(err)} — kiểm tra backend/.env`);
    }
  });

  let shuttingDown = false;
  function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[server] Received ${signal}, shutting down gracefully...`);

    const forceTimer = setTimeout(() => {
      console.error('[server] Forced shutdown after timeout');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceTimer.unref();

    server.close(async closeErr => {
      if (closeErr) {
        console.error('[server] Close error:', pool.describeDbError(closeErr));
      }
      try {
        await pool.end();
      } catch (dbErr) {
        console.error('[db] Pool close error:', pool.describeDbError(dbErr));
      }
      clearTimeout(forceTimer);
      process.exit(closeErr ? 1 : 0);
    });
    server.closeIdleConnections?.();
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  return server;
}

if (require.main === module) {
  start();
}

module.exports = { app, start, parseTrustProxy, parseCorsOrigin, clearHealthCache };
