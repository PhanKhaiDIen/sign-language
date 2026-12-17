import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Volume2, X } from 'lucide-react';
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
  const [visible, setVisible] = useState(false);
  const attempted = useRef(false);
  const key = user && `fingspell:voice-day:${user.id}`;
  const ready = Boolean(summary);

  const reveal = useEffectEvent(() => setVisible(true));

  useEffect(() => {
    const day = vietnamDate(Date.now());
    if (!enabled || !key || !ready || attempted.current || alreadyReminded(key, day)) return;
    const timer = setTimeout(() => reveal(), 0);
    return () => clearTimeout(timer);
  }, [enabled, key, ready]);

  // Always derive live streak/XP/goal values from summary so /goal updates reflect immediately.
  const message = visible && summary
    ? t('voice.daily', {
      streak: summary.streak.current,
      xp: summary.dailyGoal.todayXp,
      target: summary.dailyGoal.target,
    })
    : null;

  const readReminder = useEffectEvent(() => {
    if (attempted.current || !message) return;
    if (window.speechSynthesis?.speaking || window.speechSynthesis?.pending) return;
    attempted.current = true;
    const day = vietnamDate(Date.now());
    const spoken = read(message, {
      start: () => { claimDailyReminder(window, key, day); },
      finish: () => { /* keep banner until dismissed */ },
    });
    if (!spoken) attempted.current = false;
  });

  useEffect(() => {
    if (!key || !enabled || !visible) return;
    const listeners = new AbortController();
    function play() {
      if (navigator.userActivation?.hasBeenActive === false) return;
      if (window.speechSynthesis?.speaking || window.speechSynthesis?.pending) return;
      listeners.abort();
      readReminder();
    }
    window.addEventListener('pointerup', play, { signal: listeners.signal });
    window.addEventListener('click', play, { signal: listeners.signal });
    window.addEventListener('keydown', play, { signal: listeners.signal });
    play();
    return () => listeners.abort();
  }, [key, enabled, visible]);

  if (!message || !enabled) return null;
  return (
    <div className="voice-reminder">
      <div className="voice-reminder-inner">
        <p role="status">
          <Volume2 size={17} aria-hidden="true" />
          <span>{message}</span>
        </p>
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={() => {
            stop();
            if (key) claimDailyReminder(window, key, vietnamDate(Date.now()));
            setVisible(false);
          }}
        >
          <X size={15} aria-hidden="true" /> {t('voice.dismiss')}
        </button>
      </div>
    </div>
  );
}
