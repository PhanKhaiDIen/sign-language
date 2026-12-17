import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { setUnauthorizedHandler } from '../services/api';
import { isJwtExpired } from '../utils/jwt';

const AuthContext = createContext(null);

function isValidUser(user) {
  return Boolean(
    user &&
    typeof user === 'object' &&
    !Array.isArray(user) &&
    (typeof user.id === 'number' || (typeof user.id === 'string' && user.id.trim() !== '')) &&
    typeof user.username === 'string' &&
    user.username.trim() !== ''
  );
}

function readStoredSession() {
  try {
    const token = localStorage.getItem('token');
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    if (token && isValidUser(user) && !isJwtExpired(token)) return { token, user };
  } catch {
    // localStorage hỏng → coi như chưa đăng nhập
  }
  return null;
}

function clearStoredSession() {
  try {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  } catch { /* The current session can still be cleared in memory. */ }
}

function loadSession() {
  const stored = readStoredSession();
  if (stored) return stored;
  clearStoredSession();
  return { token: null, user: null };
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

  // Đồng bộ đăng nhập / đăng xuất giữa các tab cùng trình duyệt
  useEffect(() => {
    function onStorage(event) {
      if (event.key !== null && event.key !== 'token' && event.key !== 'user') return;
      const next = readStoredSession();
      if (next) {
        activeToken.current = next.token;
        setSession(next);
        return;
      }
      let hasToken = false;
      try { hasToken = Boolean(localStorage.getItem('token')); } catch { /* treat unreadable storage as signed out */ }
      if (!hasToken) {
        activeToken.current = null;
        setSession({ token: null, user: null });
      }
    }
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const value = useMemo(
    () => ({ user: session.user, token: session.token, session, login, logout }),
    [session, login, logout],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  return useContext(AuthContext);
}
