import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useI18n } from '../i18n/I18nContext';
import { cancelSpeech, DEFAULT_VOICE, speak, speechAvailable } from '../utils/voice';

const VoiceContext = createContext(null);
const KEY = 'fingspell:voice';

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return {
      enabled: saved?.enabled === true,
      rate: saved?.rate >= 0.5 && saved.rate <= 1.5 && typeof saved.rate === 'number'
        ? saved.rate : DEFAULT_VOICE.rate,
    };
  } catch {
    return DEFAULT_VOICE;
  }
}

export function VoiceProvider({ children }) {
  const { key } = useLocation();
  const { lang } = useI18n();
  const [settings, setSettings] = useState(loadSettings);
  const { enabled, rate } = settings;
  const available = speechAvailable();
  useLayoutEffect(() => () => cancelSpeech(), [key, lang, enabled]);

  const updateSettings = useCallback((next) => {
    setSettings(prev => {
      const updated = { ...prev, ...next };
      try { localStorage.setItem(KEY, JSON.stringify(updated)); } catch { /* Keep session settings. */ }
      return updated;
    });
  }, []);

  const locale = lang === 'vi' ? 'vi-VN' : 'en-US';
  const value = useMemo(() => ({
    available,
    enabled: available && enabled,
    rate,
    locale,
    updateSettings,
  }), [available, enabled, rate, locale, updateSettings]);

  return <VoiceContext.Provider value={value}>{children}</VoiceContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useVoice() {
  const settings = useContext(VoiceContext);
  const { locale, rate } = settings;
  const owner = useRef(Symbol('speech'));
  const stop = useCallback(() => cancelSpeech(owner.current), []);
  useLayoutEffect(() => stop, [stop]);
  const read = useCallback((text, callbacks) => {
    speak(text, { ...callbacks, locale, rate, owner: owner.current });
  }, [locale, rate]);
  return useMemo(() => ({ ...settings, read, stop }), [settings, read, stop]);
}
