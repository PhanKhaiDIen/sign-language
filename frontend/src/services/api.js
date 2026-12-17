import * as mock from './mockApi.js';

const API_URL = import.meta.env?.VITE_API_URL || 'http://localhost:5000/api';
// npm run dev:mock → dùng backend giả lập trong trình duyệt (không cần DB/backend)
export const USE_MOCK = import.meta.env?.VITE_USE_MOCK === 'true';

const DEFAULT_TIMEOUT_MS = 15_000;
const CHAT_TIMEOUT_MS = 30_000;

// AuthContext đăng ký hàm này để tự đăng xuất khi server báo token hết hạn (401)
let onUnauthorized = null;
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

async function request(path, { method = 'GET', body, token, timeoutMs = DEFAULT_TIMEOUT_MS, fallbackError = 'err.server' } = {}) {
  const unauthorized = onUnauthorized;
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller && timeoutMs > 0
    ? setTimeout(() => controller.abort(), timeoutMs)
    : null;

  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller?.signal,
    });
  } catch (err) {
    const timedOut = err?.name === 'AbortError';
    throw Object.assign(new Error(timedOut ? 'err.network' : 'network'), { status: 0, timedOut });
  } finally {
    if (timer) clearTimeout(timer);
  }

  // Server có thể trả HTML/rỗng (404, proxy lỗi...) → không để res.json() làm crash
  const data = await res.json().catch(() => null);

  if (!res.ok) {
    if (res.status === 401 && token && unauthorized === onUnauthorized) unauthorized?.(token);
    throw Object.assign(new Error(data?.message || fallbackError), { status: res.status });
  }
  return data;
}

function real_registerUser(username, email, password) {
  return request('/auth/register', {
    method: 'POST',
    body: { username, email, password },
    fallbackError: 'err.server',
  });
}

function real_loginUser(email, password) {
  return request('/auth/login', {
    method: 'POST',
    body: { email, password },
    fallbackError: 'err.server',
  });
}

function real_fetchTrainingSamples() {
  return request('/training-samples', { fallbackError: 'err.server' });
}

// replace = true → ghi đè toàn bộ dataset trên server; false → thêm vào
function real_uploadTrainingSamples(samples, token, { replace = false } = {}) {
  return request(`/training-samples/bulk${replace ? '?replace=true' : ''}`, {
    method: 'POST',
    body: samples,
    token,
    fallbackError: 'err.server',
  });
}

function real_clearTrainingSamples(token) {
  return request('/training-samples', { method: 'DELETE', token, fallbackError: 'err.server' });
}

function real_savePracticeResult(result, token) {
  return request('/practice/results', {
    method: 'POST',
    body: result,
    token,
    fallbackError: 'err.server',
  });
}

function real_fetchPracticeStats(token) {
  return request('/practice/stats', { token, fallbackError: 'err.server' });
}

// Mock lỗi 401 cũng phải tự đăng xuất giống backend thật
function withMock(realFn, mockFn, tokenIndex) {
  if (!USE_MOCK) return realFn;
  return async (...args) => {
    const unauthorized = onUnauthorized;
    const token = args[tokenIndex];
    try {
      return await mockFn(...args);
    } catch (err) {
      if (err.status === 401 && token && unauthorized === onUnauthorized) unauthorized?.(token);
      throw err;
    }
  };
}

export const registerUser = withMock(real_registerUser, mock.registerUser);
export const loginUser = withMock(real_loginUser, mock.loginUser);

// Cache bộ mẫu huấn luyện trong bộ nhớ (gộp request đồng thời) và xoá cache khi upload/clear.
let trainingSamplesCache = null;

export function invalidateTrainingSamplesCache() {
  trainingSamplesCache = null;
}

const fetchTrainingSamplesImpl = withMock(real_fetchTrainingSamples, mock.fetchTrainingSamples);
const uploadTrainingSamplesImpl = withMock(real_uploadTrainingSamples, mock.uploadTrainingSamples, 1);
const clearTrainingSamplesImpl = withMock(real_clearTrainingSamples, mock.clearTrainingSamples, 0);

export function fetchTrainingSamples() {
  if (!trainingSamplesCache) {
    trainingSamplesCache = fetchTrainingSamplesImpl().catch(err => {
      trainingSamplesCache = null;
      throw err;
    });
  }
  return trainingSamplesCache;
}

export async function uploadTrainingSamples(samples, token, opts) {
  const result = await uploadTrainingSamplesImpl(samples, token, opts);
  invalidateTrainingSamplesCache();
  return result;
}

export async function clearTrainingSamples(token) {
  const result = await clearTrainingSamplesImpl(token);
  invalidateTrainingSamplesCache();
  return result;
}

export const savePracticeResult = withMock(real_savePracticeResult, mock.savePracticeResult, 1);
export const fetchPracticeStats = withMock(real_fetchPracticeStats, mock.fetchPracticeStats, 0);

export const fetchSummary = withMock(token => request('/me/summary', { token }), mock.fetchSummary, 0);
export const updateSettings = withMock(
  (body, token) => request('/me/settings', { method: 'PATCH', body, token }),
  mock.updateSettings, 1,
);
export const completeLesson = withMock(
  (lessonId, body, token) => request(`/lessons/${encodeURIComponent(lessonId)}/complete`, { method: 'POST', body, token }),
  mock.completeLesson, 2,
);
export const fetchLeaderboard = withMock(() => request('/leaderboard/weekly'), mock.fetchLeaderboard);
export const sendChat = withMock(
  (body, token) => request('/chat', { method: 'POST', body, token, timeoutMs: CHAT_TIMEOUT_MS }),
  mock.sendChat, 1,
);
