import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { useVoice } from '../context/VoiceContext';
import { useI18n } from '../i18n/I18nContext';

const IDLE_MS = 20_000;

export function useIdleNudge() {
  const { t } = useI18n();
  const { enabled, read, stop } = useVoice();
  const [absence, setAbsence] = useState(null);
  const [nudged, setNudged] = useState(null);
  const message = absence && absence === nudged ? t('voice.idle') : '';
  const readNudge = useEffectEvent(() => {
    if (enabled) read(message);
  });

  useEffect(() => {
    if (!absence) return;
    const timer = setTimeout(() => setNudged(absence), Math.max(0, IDLE_MS - (performance.now() - absence.since)));
    return () => clearTimeout(timer);
  }, [absence]);

  useEffect(() => {
    if (!absence || absence !== nudged) return;
    readNudge();
    return stop;
  }, [absence, nudged, stop]);

  const observeHand = useCallback(results => {
    if (results.multiHandLandmarks?.length) {
      setAbsence(null);
    } else {
      const since = performance.now();
      setAbsence(current => current ?? { since });
    }
  }, []);
  return { message, observeHand };
}
