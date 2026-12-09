import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { fetchSummary } from '../services/api';
import { useI18n } from '../i18n/I18nContext';

const GamificationContext = createContext(null);

function UserProgress({ children }) {
  const { token } = useAuth();
  const { t } = useI18n();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const current = useRef(null);
  const revision = useRef(0);

  const refresh = useCallback(async () => {
    if (!token) return;
    const id = ++revision.current;
    setLoading(true);
    setError(null);
    try {
      const next = await fetchSummary(token);
      if (revision.current !== id) return;
      current.current = next;
      setSummary(next);
    } catch (err) {
      if (revision.current === id) setError(err);
    } finally {
      if (revision.current === id) setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    // Start outside the effect so Strict Mode cleanup can invalidate the first call.
    const timer = setTimeout(refresh, 0);
    return () => {
      clearTimeout(timer);
      revision.current += 1;
    };
  }, [refresh]);

  const applyResult = useCallback(({ summary: next, newAchievements = [] }) => {
    if (!next) return;
    const previous = current.current;
    const level = previous && next.level > previous.level ? next.level : null;
    if (!previous || next.xp >= previous.xp) {
      revision.current += 1;
      current.current = next;
      setSummary(next);
      setError(null);
      setLoading(false);
    }
    if (level || newAchievements.length) {
      setNotice({ level, badges: newAchievements });
    }
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6500);
    return () => clearTimeout(timer);
  }, [notice]);

  return (
    <GamificationContext.Provider value={{ summary, loading, error, refresh, applyResult }}>
      {children}
      <div className="v2-toast" role="status" aria-atomic="true">
        {notice && (
          <div className="paper v2-toast-body">
            {notice.level && <p>{t('v2.levelUp', { n: notice.level })}</p>}
            {notice.badges.map(id => <p key={id}>{t('v2.badgeUnlocked', { name: t(`v2.badges.${id}`) })}</p>)}
          </div>
        )}
      </div>
    </GamificationContext.Provider>
  );
}

export function GamificationProvider({ children }) {
  const { token } = useAuth();
  return <UserProgress key={token}>{children}</UserProgress>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useGamification() {
  return useContext(GamificationContext);
}
