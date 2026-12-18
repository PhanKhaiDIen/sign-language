import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useGamification } from '../context/GamificationContext';
import { useVoice } from '../context/VoiceContext';
import { useI18n } from '../i18n/I18nContext';
import { vietnamDate } from '../utils/gamification';
import { claimDailyReminder } from '../utils/voice';

function alreadyReminded(key, day) {
  try { return localStorage.getItem(key) === day; } catch { return false; }
}

export default function DailyVoiceReminder() {
  const { user } = useAuth();
  const { summary } = useGamification();
  const { enabled, read, stop } = useVoice();
  const { t } = useI18n();
  const [reminder, setReminder] = useState(null);
  const attempted = useRef(false);
  const key = user && `fingspell:voice-day:${user.id}`;
  const ready = Boolean(summary);
  const prepare = useEffectEvent(() => {
    const { todayXp, target } = summary.dailyGoal;
    setReminder({ streak: summary.streak.current, xp: todayXp, target });
  });

  useEffect(() => {
    const day = vietnamDate(Date.now());
    if (!enabled || !key || !ready || attempted.current || alreadyReminded(key, day)) return;
    const timer = setTimeout(() => prepare(), 0);
    return () => clearTimeout(timer);
  }, [enabled, key, ready]);

  const message = reminder && t('voice.daily', reminder);
  const readReminder = useEffectEvent(() => {
    if (attempted.current) return;
    attempted.current = true;
    if (claimDailyReminder(window, key, vietnamDate(Date.now()))) read(message);
  });

  useEffect(() => {
    if (!key || !enabled || !reminder) return;
    const listeners = new AbortController();
    function play() {
      if (navigator.userActivation?.hasBeenActive === false) return;
      listeners.abort();
      readReminder();
    }
    // Some browsers require a gesture before speech can start.
    window.addEventListener('pointerup', play, { signal: listeners.signal });
    window.addEventListener('click', play, { signal: listeners.signal });
    window.addEventListener('keydown', play, { signal: listeners.signal });
    play();
    return () => listeners.abort();
  }, [key, enabled, reminder]);

  if (!message || !enabled) return null;
  return (
    <div className="voice-reminder">
      <p role="status">{message}</p>
      <button type="button" className="btn btn-sm btn-ghost" onClick={() => { stop(); setReminder(null); }}>
        {t('voice.dismiss')}
      </button>
    </div>
  );
}
