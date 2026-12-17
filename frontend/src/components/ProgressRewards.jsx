import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Flame,
  GraduationCap,
  Lock,
  Medal,
  RefreshCw,
  Sparkles,
  Star,
  Trophy,
  Zap,
} from 'lucide-react';
import { useGamification } from '../context/GamificationContext';
import { useI18n } from '../i18n/I18nContext';
import { fetchLeaderboard } from '../services/api';
import { ACHIEVEMENT_IDS } from '../utils/gamification';

const BADGE_ICONS = {
  first_sign: Sparkles,
  streak_3: Flame,
  streak_7: Flame,
  xp_100: Zap,
  xp_500: Zap,
  perfect_lesson: Star,
  alphabet_complete: GraduationCap,
};

function WeeklyLeaderboard() {
  const { t, lang } = useI18n();
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    fetchLeaderboard()
      .then(board => {
        if (active) setData(board);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [retry]);

  const week = data && new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeZone: 'UTC' })
    .format(new Date(data.weekStart));
  const hasEntries = Boolean(data?.entries?.length);

  return (
    <section className="pg-panel paper" data-deal data-tilt>
      <div className="pg-panel-head">
        <h2>{t('v2.leaderboard')}</h2>
        {hasEntries && (
          <span className="pg-pill pg-pill-gold">
            <Trophy size={14} aria-hidden="true" />
            {t('v2.podium')}
          </span>
        )}
      </div>

      {error ? (
        <div className="pg-panel-error">
          <p className="error-note" role="alert">
            <AlertCircle size={17} aria-hidden="true" />
            <span>{t('v2.leaderboardError')}</span>
          </p>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setError(false);
              setRetry(n => n + 1);
            }}
          >
            <RefreshCw size={15} aria-hidden="true" /> {t('learn.retry')}
          </button>
        </div>
      ) : !data ? (
        <p className="pg-empty" role="status">{t('common.loading')}</p>
      ) : (
        <>
          <p className="v2-week-label">{t('v2.weekStart', { date: week })}</p>
          {hasEntries ? (
            <ol className="v2-ranking">
              {data.entries.map(({ rank, username, xp }) => {
                const podiumClass = rank <= 3 ? `rank-${rank}` : undefined;
                const RankIcon = rank === 1 ? Trophy : rank <= 3 ? Medal : null;
                return (
                  <li key={`${rank}-${username}`} value={rank} className={podiumClass}>
                    <span className="v2-rank-num">{rank}</span>
                    <div className="v2-rank-row">
                      <span className="pg-rank-name">
                        {RankIcon && (
                          <RankIcon
                            size={15}
                            className={`pg-rank-icon is-rank-${rank}`}
                            aria-hidden="true"
                          />
                        )}
                        <span>{username}</span>
                      </span>
                      <strong>{t('v2.xp', { n: xp })}</strong>
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="pg-empty">{t('v2.leaderboardEmpty')}</p>
          )}
        </>
      )}
    </section>
  );
}

export default function ProgressRewards() {
  const { t } = useI18n();
  const { summary, error, refresh } = useGamification();
  const unlocked = new Set(summary?.achievements.map(badge => badge.id));

  return (
    <div className="pg-two v2-rewards">
      <section className="pg-panel paper" data-deal data-tilt>
        <div className="pg-panel-head">
          <h2>{t('v2.achievements')}</h2>
          {summary && (
            <span className="pg-pill">
              <Award size={14} aria-hidden="true" />
              {unlocked.size}/{ACHIEVEMENT_IDS.length}
            </span>
          )}
        </div>

        {error && (
          <div className="pg-panel-error">
            <p className="error-note" role="alert">
              <AlertCircle size={17} aria-hidden="true" />
              <span>{t('learn.loadError')}</span>
            </p>
            <button type="button" className="btn btn-sm" onClick={refresh}>
              <RefreshCw size={15} aria-hidden="true" /> {t('learn.retry')}
            </button>
          </div>
        )}

        {summary ? (
          <ul className="v2-badges">
            {ACHIEVEMENT_IDS.map(id => {
              const earned = unlocked.has(id);
              const Icon = earned ? (BADGE_ICONS[id] ?? Award) : Lock;
              return (
                <li key={id} className={earned ? 'is-earned' : 'is-locked'}>
                  <span className="pg-badge-icon" aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  <strong>{t(`v2.badges.${id}`)}</strong>
                  <span className="pg-badge-status">
                    {earned && <CheckCircle2 size={12} aria-hidden="true" />}
                    {t(earned ? 'v2.earned' : 'learn.locked')}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          !error && <p className="pg-empty" role="status">{t('common.loading')}</p>
        )}
      </section>

      <WeeklyLeaderboard />
    </div>
  );
}
