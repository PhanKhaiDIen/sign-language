const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// AuthContext đăng ký hàm này để tự đăng xuất khi server báo token hết hạn (401)
let onUnauthorized = null;
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

async function request(path, { method = 'GET', body, token, fallbackError = 'Có lỗi xảy ra' } = {}) {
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
    throw new Error('Không kết nối được tới server');
  }

  // Server có thể trả HTML/rỗng (404, proxy lỗi...) → không để res.json() làm crash
  const data = await res.json().catch(() => null);

  if (!res.ok) {
    if (res.status === 401 && token && onUnauthorized) onUnauthorized();
    throw new Error(data?.message || `${fallbackError} (HTTP ${res.status})`);
  }
  return data;
}

export function registerUser(username, email, password) {
  return request('/auth/register', {
    method: 'POST',
    body: { username, email, password },
    fallbackError: 'Đăng ký thất bại',
  });
}

export function loginUser(email, password) {
  return request('/auth/login', {
    method: 'POST',
    body: { email, password },
    fallbackError: 'Đăng nhập thất bại',
  });
}

export function fetchTrainingSamples() {
  return request('/training-samples', { fallbackError: 'Không tải được dataset' });
}

// replace = true → ghi đè toàn bộ dataset trên server; false → thêm vào
export function uploadTrainingSamples(samples, token, { replace = false } = {}) {
  return request(`/training-samples/bulk${replace ? '?replace=true' : ''}`, {
    method: 'POST',
    body: samples,
    token,
    fallbackError: 'Upload thất bại',
  });
}

export function clearTrainingSamples(token) {
  return request('/training-samples', { method: 'DELETE', token, fallbackError: 'Xóa thất bại' });
}

export function savePracticeResult(result, token) {
  return request('/practice/results', {
    method: 'POST',
    body: result,
    token,
    fallbackError: 'Lưu kết quả luyện tập thất bại',
  });
}

export function fetchPracticeStats(token) {
  return request('/practice/stats', { token, fallbackError: 'Không tải được thống kê luyện tập' });
}

