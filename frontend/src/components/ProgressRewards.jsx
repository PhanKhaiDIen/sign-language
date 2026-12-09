import { useEffect, useState } from 'react';
import { Award, Lock } from 'lucide-react';
import { useGamification } from '../context/GamificationContext';
import { useI18n } from '../i18n/I18nContext';
import { fetchLeaderboard } from '../services/api';
import { ACHIEVEMENT_IDS } from '../utils/gamification';

function WeeklyLeaderboard() {
  const { t, lang } = useI18n();
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    fetchLeaderboard()
      .then(board => { if (active) setData(board); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [retry]);

  const week = data && new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeZone: 'UTC' })
    .format(new Date(data.weekStart));
  return (
    <section className="pg-panel paper">
      <h2>{t('v2.leaderboard')}</h2>
      {error ? <>
        <p role="alert">{t('v2.leaderboardError')}</p>
        <button className="btn" onClick={() => { setError(false); setRetry(n => n + 1); }}>{t('learn.retry')}</button>
      </> : !data ? <p role="status">{t('common.loading')}</p> : <>
        <p>{t('v2.weekStart', { date: week })}</p>
        {data.entries.length ? <ol className="v2-ranking">
          {data.entries.map(({ rank, username, xp }) => (
            <li key={rank} value={rank}>
              <div><span>{username}</span><strong>{t('v2.xp', { n: xp })}</strong></div>
            </li>
          ))}
        </ol> : <p>{t('v2.leaderboardEmpty')}</p>}
      </>}
    </section>
  );
}

export default function ProgressRewards() {
  const { t } = useI18n();
  const { summary, error, refresh } = useGamification();
  const unlocked = new Set(summary?.achievements.map(badge => badge.id));
  return (
    <div className="pg-two v2-rewards">
      <section className="pg-panel paper">
        <h2>{t('v2.achievements')}</h2>
        {error && <>
          <p role="alert">{t('learn.loadError')}</p>
          <button className="btn" onClick={refresh}>{t('learn.retry')}</button>
        </>}
        {summary ? <ul className="v2-badges">
          {ACHIEVEMENT_IDS.map(id => {
            const earned = unlocked.has(id);
            const Icon = earned ? Award : Lock;
            return <li key={id} className={earned ? 'is-earned' : undefined}>
              <Icon size={20} aria-hidden="true" />
              <strong>{t('v2.badges.' + id)}</strong>
              <span>{t(earned ? 'v2.earned' : 'learn.locked')}</span>
            </li>;
          })}
        </ul> : !error && <p role="status">{t('common.loading')}</p>}
      </section>
      <WeeklyLeaderboard />
    </div>
  );
}
