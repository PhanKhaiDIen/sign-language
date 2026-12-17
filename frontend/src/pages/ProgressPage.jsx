import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  CircleDot,
  Gauge,
  GraduationCap,
  Move,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useGamification } from '../context/GamificationContext';
import { errText, useI18n } from '../i18n/I18nContext';
import { fetchPracticeStats } from '../services/api';
import { lessons } from '../utils/curriculum';
import { STATIC_LETTERS } from '../utils/gamification';
import { LETTERS } from '../utils/handFeatures';
import { edgeClass, MOTION_LETTERS } from '../utils/letters';
import { useDeal, useTiltAll } from '../motion/motion';
import ProgressRewards from '../components/ProgressRewards';
import VoiceSettings from '../components/VoiceSettings';
import './ProgressPage.css';

const STATIC_SET = new Set(STATIC_LETTERS);
const MOTION_SET = new Set(MOTION_LETTERS);

// A letter counts as mastered in practice after >= 3 attempts at >= 80% accuracy
function bucket(acc, n) {
  if (n >= 3 && acc >= 80) return 'good';
  if (acc >= 50) return 'mid';
  return 'low';
}

function letterState(letter, row, lessonMastered) {
  if (MOTION_SET.has(letter)) {
    return { status: 'motion', fill: 0, tried: false, fromLesson: false };
  }
  const hasPractice = Boolean(row && row.attempts > 0);
  if (hasPractice && row.attempts >= 3) {
    return { status: bucket(row.accuracy, row.attempts), fill: row.accuracy / 100, tried: true, fromLesson: false };
  }
  if (lessonMastered) {
    if (hasPractice && row.accuracy < 60) {
      return { status: bucket(row.accuracy, row.attempts), fill: row.accuracy / 100, tried: true, fromLesson: false };
    }
    return {
      status: 'good',
      fill: hasPractice ? row.accuracy / 100 : 1,
      tried: hasPractice,
      fromLesson: !hasPractice,
    };
  }
  if (hasPractice) {
    return { status: bucket(row.accuracy, row.attempts), fill: row.accuracy / 100, tried: true, fromLesson: false };
  }
  return { status: 'none', fill: 0, tried: false, fromLesson: false };
}

export default function ProgressPage() {
  const { token } = useAuth();
  const { summary: gamification, refresh: refreshGamification } = useGamification();
  const { t, lang } = useI18n();
  const scope = useRef(null);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const hasStats = Boolean(stats);

  useDeal(scope, [hasStats]);
  useTiltAll(scope, { max: 3 }, [hasStats]);

  const loadStats = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchPracticeStats(token)
      .then(data => setStats(data))
      .catch(err => setError(err))
      .finally(() => setLoading(false));
  }, [token]);

  const handleRefresh = useCallback(() => {
    loadStats();
    refreshGamification();
  }, [loadStats, refreshGamification]);

  useEffect(() => {
    let ignore = false;
    fetchPracticeStats(token)
      .then(data => {
        if (!ignore) setStats(data);
      })
      .catch(err => {
        if (!ignore) setError(err);
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [token]);

  const summary = stats?.summary || { attempts: 0, correct: 0, accuracy: 0 };

  const byLetter = useMemo(() => {
    const map = Object.create(null);
    (stats?.byLabel || []).forEach(row => {
      map[row.targetLabel] = row;
    });
    return map;
  }, [stats]);

  const completedLessons = gamification?.lessons;
  const lessonMasteredLetters = useMemo(() => {
    const mastered = new Set();
    if (!completedLessons) return mastered;
    for (const lesson of lessons) {
      const record = completedLessons[lesson.id];
      if (!record || (record.stars ?? 0) < 1) continue;
      for (const ch of lesson.letters ?? []) {
        if (STATIC_SET.has(ch)) mastered.add(ch);
      }
    }
    return mastered;
  }, [completedLessons]);

  const byLabel = stats?.byLabel || [];
  const learned = STATIC_LETTERS.filter(
    letter => letterState(letter, byLetter[letter], lessonMasteredLetters.has(letter)).status === 'good',
  ).length;
  const staticTotal = STATIC_LETTERS.length;
  const learnedPct = staticTotal ? Math.round((learned / staticTotal) * 100) : 0;

  const weakest = byLabel
    .filter(row => (
      STATIC_SET.has(row.targetLabel)
      && row.attempts > 0
      && letterState(row.targetLabel, row, lessonMasteredLetters.has(row.targetLabel)).status !== 'good'
    ))
    .slice(0, 6);

  const recent = stats?.recent || [];
  const locale = lang === 'vi' ? 'vi-VN' : 'en-US';

  const kpis = [
    {
      key: 'attempts',
      label: t('progress.attempts'),
      value: summary.attempts,
      icon: Activity,
      tone: 'neutral',
    },
    {
      key: 'correct',
      label: t('progress.correct'),
      value: summary.correct,
      icon: CheckCircle2,
      tone: 'ok',
    },
    {
      key: 'accuracy',
      label: t('progress.accuracy'),
      value: `${summary.accuracy}%`,
      icon: Gauge,
      tone: 'accent',
    },
    {
      key: 'learned',
      label: t('progress.learned'),
      value: learned,
      suffix: `/${staticTotal}`,
      progress: learnedPct,
      icon: GraduationCap,
      tone: 'gold',
    },
  ];

  return (
    <div className="page pg" ref={scope}>
      <header className="wb-head" data-deal>
        <div>
          <h1>{t('progress.title')}</h1>
          <p className="pg-lead">{t('progress.lead')}</p>
        </div>
        <button type="button" className="btn btn-sm" onClick={handleRefresh} disabled={loading}>
          <RefreshCw size={16} className={loading ? 'wb-spin' : ''} aria-hidden="true" />
          {t('progress.refresh')}
        </button>
      </header>

      {error && (
        <div className="pg-error-bar" role="alert">
          <p className="error-note">
            <AlertCircle size={18} aria-hidden="true" />
            <span>{errText(t, error)}</span>
          </p>
          <button type="button" className="btn btn-sm" onClick={handleRefresh}>
            <RefreshCw size={15} aria-hidden="true" /> {t('learn.retry')}
          </button>
        </div>
      )}

      {loading && !stats && (
        <div className="paper pg-loading" role="status">
          <p>{t('common.loading')}</p>
        </div>
      )}

      {stats && (
        <>
          <section className="pg-summary" aria-label={t('progress.title')}>
            {kpis.map(({ key, label, value, suffix, progress, icon: Icon, tone }) => (
              <div key={key} className={`pg-stat paper pg-stat--${tone}`} data-deal data-tilt>
                <div className="pg-stat-head">
                  <span className="label">{label}</span>
                  <span className="pg-stat-icon" aria-hidden="true">
                    <Icon size={17} />
                  </span>
                </div>
                <strong className="pg-stat-val">
                  {value}
                  {suffix && <span className="pg-stat-suffix">{suffix}</span>}
                </strong>
                {progress !== undefined && (
                  <div className="pg-stat-bar" aria-hidden="true">
                    <i style={{ width: `${progress}%` }} />
                  </div>
                )}
              </div>
            ))}
          </section>

          <section className="pg-map-section paper" data-deal>
            <div className="pg-map-head">
              <div>
                <h2 className="pg-h2">{t('progress.mapTitle')}</h2>
                <p className="pg-legend">{t('progress.legend')}</p>
              </div>
              <ul className="pg-legend-chips" aria-hidden="true">
                <li className="pg-chip is-good">
                  <CheckCircle2 size={14} /> {t('progress.learned')}
                </li>
                <li className="pg-chip is-mid">
                  <CircleDot size={14} /> {t('nav.practice')}
                </li>
                <li className="pg-chip is-low">
                  <XCircle size={14} /> {t('practice.weak')}
                </li>
                <li className="pg-chip is-motion">
                  <Move size={14} /> {t('learn.motionBadge')}
                </li>
                <li className="pg-chip is-none">
                  <span className="pg-chip-dash" /> {t('progress.notTried')}
                </li>
              </ul>
            </div>

            <div className="pg-map">
              {LETTERS.map(letter => {
                const row = byLetter[letter];
                const state = letterState(letter, row, lessonMasteredLetters.has(letter));
                const isMotion = state.status === 'motion';
                const to = isMotion ? '/guide#motion-letters' : `/practice?letter=${letter}`;
                const ariaDesc = isMotion
                  ? t('progress.motion')
                  : state.tried
                    ? `${row.accuracy}%, ${t('progress.timesRight', { c: row.correct, n: row.attempts })}`
                    : state.fromLesson
                      ? t('learn.completed')
                      : t('progress.notTried');

                return (
                  <Link
                    key={letter}
                    to={to}
                    className={`pg-cell is-${state.status} ${edgeClass(letter)}`}
                    style={{ '--fill': state.fill }}
                    aria-label={`${letter}: ${ariaDesc}`}
                  >
                    <span className="pg-cell-fill" aria-hidden="true" />
                    <span className="pg-cell-letter">{letter}</span>
                    <span className="pg-cell-meta">
                      {state.status === 'good' && <CheckCircle2 size={14} aria-hidden="true" />}
                      {state.status === 'mid' && <CircleDot size={13} aria-hidden="true" />}
                      {state.status === 'low' && <XCircle size={14} aria-hidden="true" />}
                      {isMotion && <Move size={14} aria-hidden="true" />}
                      {state.tried ? (
                        <span>{row.accuracy}%</span>
                      ) : isMotion ? (
                        <span className="pg-cell-motion">{t('learn.motionBadge')}</span>
                      ) : state.fromLesson ? null : (
                        <span>—</span>
                      )}
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        </>
      )}

      <ProgressRewards />

      {stats && (
        <section className="pg-two">
          <div className="pg-panel paper" data-deal data-tilt>
            <h2>{t('progress.weakTitle')}</h2>
            {weakest.length === 0 ? (
              <p className="pg-empty">{t(byLabel.length > 0 ? 'progress.weakNone' : 'progress.weakEmpty')}</p>
            ) : (
              <ul className="pg-weak">
                {weakest.map(row => (
                  <li key={row.targetLabel}>
                    <span className={`tile pg-weak-tile ${edgeClass(row.targetLabel)}`}>{row.targetLabel}</span>
                    <div className="pg-weak-body">
                      <div className="pg-weak-top">
                        <span>{t('progress.timesRight', { c: row.correct, n: row.attempts })}</span>
                        <strong>{row.accuracy}%</strong>
                      </div>
                      <div className="pg-meter">
                        <i
                          style={{ width: `${row.accuracy}%` }}
                          className={`is-${bucket(row.accuracy, row.attempts)}`}
                        />
                      </div>
                    </div>
                    <Link className="btn btn-ghost btn-sm" to={`/practice?letter=${row.targetLabel}`}>
                      {t('progress.practiceIt')} <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="pg-panel paper" data-deal data-tilt>
            <h2>{t('progress.recentTitle')}</h2>
            {recent.length === 0 ? (
              <p className="pg-empty">{t('progress.recentEmpty')}</p>
            ) : (
              <ul className="pg-recent">
                {recent.map((row, idx) => (
                  <li key={`${row.createdAt}-${idx}`}>
                    <span className={`pg-recent-mark ${row.isCorrect ? 'is-ok' : 'is-bad'}`}>
                      {row.isCorrect ? (
                        <CheckCircle2 size={18} aria-hidden="true" />
                      ) : (
                        <XCircle size={18} aria-hidden="true" />
                      )}
                    </span>
                    <strong className="pg-recent-letter">{row.targetLabel}</strong>
                    <span className="pg-recent-saw">{t('progress.saw', { l: row.predictedLabel })}</span>
                    <time className="pg-recent-time" dateTime={row.createdAt}>
                      {row.createdAt
                        ? new Date(row.createdAt).toLocaleString(locale, {
                          hour: '2-digit',
                          minute: '2-digit',
                          day: '2-digit',
                          month: '2-digit',
                        })
                        : ''}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      <section className="pg-prefs" data-deal>
        <VoiceSettings />
      </section>
    </div>
  );
}
