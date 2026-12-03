import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { STRINGS } from './strings';

const I18nContext = createContext(null);
const KEY = 'fingspell:lang';

function initialLang() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'vi' || saved === 'en') return saved;
  } catch {
    // localStorage bị chặn → dùng mặc định
  }
  return 'vi';
}

function lookup(dict, key) {
  return key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), dict);
}

export function I18nProvider({ children }) {
  const [lang, setLang] = useState(initialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
    try { localStorage.setItem(KEY, lang); } catch { /* bỏ qua */ }
  }, [lang]);

  const t = useCallback((key, vars) => {
    const raw = lookup(STRINGS[lang], key) ?? lookup(STRINGS.vi, key) ?? key;
    if (!vars) return raw;
    return raw.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
  }, [lang]);

  const value = useMemo(() => ({ lang, setLang, t }), [lang, t]);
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
  if (s === 409) return t('err.email409');
  if (s === 400) return t('err.invalid400');
  if (s >= 500) return t('err.server');
  return err?.message || String(err);
}
