import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState } from 'react';
import { setUnauthorizedHandler } from '../services/api';

const AuthContext = createContext(null);

// Đọc thời điểm hết hạn (exp) trong JWT. Chỉ để UI biết token đã hết hạn — server vẫn là nơi xác thực.
function isTokenExpired(token) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

function loadSession() {
  try {
    const token = localStorage.getItem('token');
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    if (token && user && !isTokenExpired(token)) return { token, user };
  } catch {
    // localStorage hỏng → coi như chưa đăng nhập
  }
  clearStoredSession();
  return { token: null, user: null };
}

function clearStoredSession() {
  try {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  } catch { /* The current session can still be cleared in memory. */ }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(loadSession);
  const activeToken = useRef(session.token);

  const login = useCallback((userData, authToken) => {
    try {
      localStorage.setItem('token', authToken);
      localStorage.setItem('user', JSON.stringify(userData));
    } catch {
      clearStoredSession();
    }
    activeToken.current = authToken;
    setSession({ token: authToken, user: userData });
  }, []);

  const logout = useCallback(() => {
    activeToken.current = null;
    clearStoredSession();
    setSession({ token: null, user: null });
  }, []);

  // Server trả 401 (token hết hạn/không hợp lệ) → đăng xuất, ProtectedRoute sẽ đưa về /login
  useLayoutEffect(() => {
    setUnauthorizedHandler(token => {
      if (token === activeToken.current) logout();
    });
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  return (
    <AuthContext.Provider value={{ user: session.user, token: session.token, session, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  return useContext(AuthContext);
}
