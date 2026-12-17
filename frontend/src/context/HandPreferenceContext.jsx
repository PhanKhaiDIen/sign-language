import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const KEY = 'dominantHand';
const DEFAULT_HAND = 'right';

const HandPreferenceContext = createContext({
  hand: DEFAULT_HAND,
  isLeft: false,
  setHand: () => {},
  toggleHand: () => {},
});

function loadHand() {
  try {
    return localStorage.getItem(KEY) === 'left' ? 'left' : DEFAULT_HAND;
  } catch {
    return DEFAULT_HAND;
  }
}

function saveHand(value) {
  try {
    localStorage.setItem(KEY, value);
  } catch { /* Keep in-memory preference when storage is unavailable. */ }
}

export function HandPreferenceProvider({ children }) {
  const [hand, setHandState] = useState(loadHand);

  const setHand = useCallback((next) => {
    const valid = next === 'left' ? 'left' : 'right';
    setHandState(valid);
    saveHand(valid);
  }, []);

  const toggleHand = useCallback(() => {
    setHandState(prev => {
      const next = prev === 'left' ? 'right' : 'left';
      saveHand(next);
      return next;
    });
  }, []);

  useEffect(() => {
    function onStorage(event) {
      if (event.key !== KEY) return;
      setHandState(event.newValue === 'left' ? 'left' : DEFAULT_HAND);
    }
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const value = useMemo(
    () => ({ hand, isLeft: hand === 'left', setHand, toggleHand }),
    [hand, setHand, toggleHand],
  );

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
