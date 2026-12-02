// Backend giả lập chạy hoàn toàn trên trình duyệt — dùng khi test chức năng / chỉnh UI mà không có DB.
// Bật bằng: npm run dev:mock   (đọc biến từ frontend/.env.mock)
// Dữ liệu lưu trong localStorage với tiền tố "mock:"; xoá bằng mockReset() trong console hoặc xoá localStorage.

const KEY_USERS = 'mock:users';
const KEY_RESULTS = 'mock:practiceResults';
const KEY_SAMPLES = 'mock:trainingSamples';
const SEED_DATASET_URL = '/data/sign_alphabet_dataset.json';

const ADMIN_EMAIL = import.meta.env.VITE_MOCK_ADMIN_EMAIL;
const ADMIN_PASSWORD = import.meta.env.VITE_MOCK_ADMIN_PASSWORD;

const delay = (ms = 250) => new Promise(r => setTimeout(r, ms)); // giả độ trễ mạng để thấy trạng thái loading

function read(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; // hết quota → chỉ giữ trong bộ nhớ
  }
}

function fail(message, status = 400) {
  const err = new Error(message);
  err.status = status;
  return err;
}

// ---------- Users ----------
function getUsers() {
  const users = read(KEY_USERS, []);
  if (ADMIN_EMAIL && !users.some(u => u.email === ADMIN_EMAIL)) {
    users.unshift({ id: 1, username: 'admin', email: ADMIN_EMAIL, password: ADMIN_PASSWORD, role: 'admin' });
    write(KEY_USERS, users);
  }
  return users;
}

function base64url(obj) {
  return btoa(unescape(encodeURIComponent(JSON.stringify(obj))))
    .replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

// Token giả có định dạng JWT (để AuthContext đọc được exp). Không có chữ ký thật.
function makeToken(user) {
  const exp = Math.floor(Date.now() / 1000) + 7 * 24 * 3600;
  return `${base64url({ alg: 'none', typ: 'JWT' })}.${base64url({ userId: user.id, username: user.username, role: user.role, exp })}.mock`;
}

function userFromToken(token) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    const user = getUsers().find(u => u.id === payload.userId);
    if (!user || payload.exp * 1000 <= Date.now()) throw new Error();
    return user;
  } catch {
    throw fail('Token không hợp lệ hoặc đã hết hạn', 401);
  }
}

export async function registerUser(username, email, password) {
  await delay();
  if (!username || !email || !password) throw fail('Vui lòng nhập đầy đủ username, email, password');
  if (String(password).length < 6) throw fail('Mật khẩu phải có ít nhất 6 ký tự');
  const users = getUsers();
  if (users.some(u => u.email === email)) throw fail('Email đã được sử dụng', 409);
  const id = Math.max(0, ...users.map(u => u.id)) + 1;
  users.push({ id, username, email, password, role: 'user' });
  write(KEY_USERS, users);
  return { message: 'Đăng ký thành công', userId: id };
}

export async function loginUser(email, password) {
  await delay();
  const user = getUsers().find(u => u.email === email && u.password === password);
  if (!user) throw fail('Email hoặc password không đúng', 401);
  return {
    message: 'Đăng nhập thành công',
    token: makeToken(user),
    user: { id: user.id, username: user.username, email: user.email, role: user.role },
  };
}

// ---------- Training samples ----------
let samplesCache = null;

async function getSamples() {
  if (samplesCache) return samplesCache;
  const saved = read(KEY_SAMPLES, null);
  if (saved) {
    samplesCache = saved;
  } else {
    const res = await fetch(SEED_DATASET_URL);
    if (!res.ok) throw fail(`Không tải được ${SEED_DATASET_URL} (HTTP ${res.status})`, 500);
    samplesCache = await res.json();
  }
  return samplesCache;
}

function requireAdmin(token) {
  const user = userFromToken(token);
  if (user.role !== 'admin') throw fail('Chỉ admin mới được thực hiện thao tác này', 403);
}

export async function fetchTrainingSamples() {
  await delay();
  return getSamples();
}

export async function uploadTrainingSamples(samples, token, { replace = false } = {}) {
  await delay();
  requireAdmin(token);
  const current = replace ? [] : await getSamples();
  samplesCache = [...current, ...samples];
  const persisted = write(KEY_SAMPLES, samplesCache);
  return {
    message: (replace ? `Đã ghi đè dataset bằng ${samples.length} mẫu` : `Đã thêm ${samples.length} mẫu`) +
      ' (mock' + (persisted ? '' : ', localStorage đầy nên mất khi tải lại trang') + ')',
  };
}

export async function clearTrainingSamples(token) {
  await delay();
  requireAdmin(token);
  samplesCache = [];
  write(KEY_SAMPLES, []);
  return { message: 'Đã xóa toàn bộ dataset (mock)' };
}

// ---------- Practice ----------
export async function savePracticeResult(result, token) {
  await delay(100);
  const user = userFromToken(token);
  const { targetLabel, predictedLabel, isCorrect, distance } = result;
  if (!targetLabel || !predictedLabel || typeof isCorrect !== 'boolean') {
    throw fail('Dữ liệu luyện tập không hợp lệ');
  }
  const all = read(KEY_RESULTS, []);
  all.push({
    userId: user.id, targetLabel, predictedLabel, isCorrect,
    distance: Number.isFinite(distance) ? distance : null,
    createdAt: new Date().toISOString(),
  });
  write(KEY_RESULTS, all);
  return { message: 'Đã lưu kết quả luyện tập', resultId: all.length };
}

// Tính giống hệt câu SQL trong backend/controllers/practiceController.js
export async function fetchPracticeStats(token) {
  await delay();
  const user = userFromToken(token);
  const mine = read(KEY_RESULTS, []).filter(r => r.userId === user.id);

  const pct = (c, n) => (n ? Math.round((c / n) * 100) : 0);
  const correct = mine.filter(r => r.isCorrect).length;
  const dists = mine.map(r => r.distance).filter(d => d != null);

  const groups = {};
  mine.forEach(r => {
    const g = groups[r.targetLabel] ?? (groups[r.targetLabel] = { targetLabel: r.targetLabel, attempts: 0, correct: 0 });
    g.attempts += 1;
    if (r.isCorrect) g.correct += 1;
  });
  const byLabel = Object.values(groups)
    .map(g => ({ ...g, accuracy: pct(g.correct, g.attempts) }))
    .sort((a, b) => a.accuracy - b.accuracy || b.attempts - a.attempts || a.targetLabel.localeCompare(b.targetLabel));

  return {
    summary: {
      attempts: mine.length,
      correct,
      accuracy: pct(correct, mine.length),
      avgDistance: dists.length ? Number((dists.reduce((a, b) => a + b, 0) / dists.length).toFixed(4)) : null,
    },
    byLabel,
    recent: [...mine].reverse().slice(0, 12).map(r => ({ targetLabel: r.targetLabel, predictedLabel: r.predictedLabel, isCorrect: r.isCorrect, distance: r.distance, createdAt: r.createdAt })),
  };
}

// Tiện ích: gõ mockReset() trong DevTools console để xoá sạch dữ liệu mock
if (import.meta.env.VITE_USE_MOCK === 'true' && typeof window !== 'undefined') {
  window.mockReset = () => {
    [KEY_USERS, KEY_RESULTS, KEY_SAMPLES].forEach(k => localStorage.removeItem(k));
    samplesCache = null;
    return 'Đã xoá dữ liệu mock — tải lại trang';
  };
}
