import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const KEY = 'fingspell:dominantHand';

function readHand() {
  try {
    return localStorage.getItem(KEY) === 'left' ? 'left' : 'right';
  } catch {
    return 'right';
  }
}

const HandPreferenceContext = createContext({
  hand: 'right',
  isLeft: false,
  setHand: () => {},
  toggleHand: () => {},
});

export function HandPreferenceProvider({ children }) {
  const [hand, setHandState] = useState(readHand);

  const setHand = useCallback((next) => {
    const clean = next === 'left' ? 'left' : 'right';
    setHandState(clean);
    try { localStorage.setItem(KEY, clean); } catch { /* ignore */ }
  }, []);

  const toggleHand = useCallback(() => {
    setHandState(prev => {
      const clean = prev === 'left' ? 'right' : 'left';
      try { localStorage.setItem(KEY, clean); } catch { /* ignore */ }
      return clean;
    });
  }, []);

  useEffect(() => {
    function onStorage(e) {
      if (e.key === KEY) setHandState(e.newValue === 'left' ? 'left' : 'right');
    }
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const value = useMemo(() => ({
    hand,
    isLeft: hand === 'left',
    setHand,
    toggleHand,
  }), [hand, setHand, toggleHand]);

  return (
    <HandPreferenceContext.Provider value={value}>
      {children}
    </HandPreferenceContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useHandPreference() {
  return useContext(HandPreferenceContext);
}
