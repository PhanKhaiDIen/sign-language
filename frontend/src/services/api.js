import * as mock from './mockApi.js';

const API_URL = import.meta.env?.VITE_API_URL || 'http://localhost:5000/api';
// npm run dev:mock → dùng backend giả lập trong trình duyệt (không cần DB/backend)
export const USE_MOCK = import.meta.env?.VITE_USE_MOCK === 'true';

// AuthContext đăng ký hàm này để tự đăng xuất khi server báo token hết hạn (401)
let onUnauthorized = null;
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

async function request(path, { method = 'GET', body, token, fallbackError = 'Có lỗi xảy ra' } = {}) {
  const unauthorized = onUnauthorized;
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw Object.assign(new Error('network'), { status: 0 });
  }

  // Server có thể trả HTML/rỗng (404, proxy lỗi...) → không để res.json() làm crash
  const data = await res.json().catch(() => null);

  if (!res.ok) {
    if (res.status === 401 && token && unauthorized === onUnauthorized) unauthorized?.(token);
    throw Object.assign(new Error(data?.message || `${fallbackError} (HTTP ${res.status})`), { status: res.status });
  }
  return data;
}

function real_registerUser(username, email, password) {
  return request('/auth/register', {
    method: 'POST',
    body: { username, email, password },
    fallbackError: 'Đăng ký thất bại',
  });
}

function real_loginUser(email, password) {
  return request('/auth/login', {
    method: 'POST',
    body: { email, password },
    fallbackError: 'Đăng nhập thất bại',
  });
}

function real_fetchTrainingSamples() {
  return request('/training-samples', { fallbackError: 'Không tải được dataset' });
}

// replace = true → ghi đè toàn bộ dataset trên server; false → thêm vào
function real_uploadTrainingSamples(samples, token, { replace = false } = {}) {
  return request(`/training-samples/bulk${replace ? '?replace=true' : ''}`, {
    method: 'POST',
    body: samples,
    token,
    fallbackError: 'Upload thất bại',
  });
}

function real_clearTrainingSamples(token) {
  return request('/training-samples', { method: 'DELETE', token, fallbackError: 'Xóa thất bại' });
}

function real_savePracticeResult(result, token) {
  return request('/practice/results', {
    method: 'POST',
    body: result,
    token,
    fallbackError: 'Lưu kết quả luyện tập thất bại',
  });
}

function real_fetchPracticeStats(token) {
  return request('/practice/stats', { token, fallbackError: 'Không tải được thống kê luyện tập' });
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
export const fetchTrainingSamples = withMock(real_fetchTrainingSamples, mock.fetchTrainingSamples);
export const uploadTrainingSamples = withMock(real_uploadTrainingSamples, mock.uploadTrainingSamples, 1);
export const clearTrainingSamples = withMock(real_clearTrainingSamples, mock.clearTrainingSamples, 0);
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
  (body, token) => request('/chat', { method: 'POST', body, token }),
  mock.sendChat, 1,
);
