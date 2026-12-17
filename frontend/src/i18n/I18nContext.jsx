import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { STRINGS } from './strings';

const I18nContext = createContext(null);
const KEY = 'fingspell:locale';
const DEFAULT_LANG = 'en';

function initialLang() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'vi' || saved === 'en') return saved;
  } catch {
    // storage bị chặn → đọc ngôn ngữ trình duyệt
  }
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.language === 'string'
      && navigator.language.toLowerCase().startsWith('vi')) {
      return 'vi';
    }
  } catch { /* ignore */ }
  return DEFAULT_LANG;
}

function lookup(dict, key) {
  return key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), dict);
}

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(initialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    function onStorage(event) {
      if (event.key !== KEY) return;
      if (event.newValue === 'vi' || event.newValue === 'en') setLangState(event.newValue);
    }
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setLang = useCallback((next) => {
    const valid = next === 'vi' ? 'vi' : 'en';
    setLangState(valid);
    try { localStorage.setItem(KEY, valid); } catch { /* bỏ qua */ }
  }, []);

  const t = useCallback((key, vars) => {
    const raw = lookup(STRINGS[lang], key) ?? lookup(STRINGS[DEFAULT_LANG], key) ?? key;
    if (!vars || typeof raw !== 'string') return raw;
    return raw.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
  }, [lang]);

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useI18n() {
  return useContext(I18nContext);
}

// Lỗi API/mạng → câu đã dịch theo mã HTTP. ctx: 'login' | 'register' | undefined
// eslint-disable-next-line react-refresh/only-export-components
export function errText(t, err, ctx) {
  const s = err?.status;
  if (s === 0) return t('err.network');
  if (s === 401) return t(ctx === 'login' ? 'err.login401' : 'err.session401');
  if (s === 403) return t('err.forbidden403');
  if (s === 404) return t('err.notFound404');
  if (s === 409) return t('err.email409');
  if (s === 413) return t('err.tooLarge413');
  if (s === 400) return t('err.invalid400');
  if (s === 429) return t('err.tooMany');
  if (s >= 500) return t('err.server');
  if (typeof err?.message === 'string' && err.message.startsWith('err.')) return t(err.message);
  return err?.message || String(err);
}
