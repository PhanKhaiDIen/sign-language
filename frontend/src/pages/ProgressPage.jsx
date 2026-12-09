import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, CheckCircle2, Move, RefreshCw, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { errText, useI18n } from '../i18n/I18nContext';
import { fetchPracticeStats } from '../services/api';
import { LETTERS } from '../utils/handFeatures';
import { edgeClass, MOTION_LETTERS } from '../utils/letters';
import { useDeal, useTiltAll } from '../motion/motion';
import ProgressRewards from '../components/ProgressRewards';
import VoiceSettings from '../components/VoiceSettings';
import './ProgressPage.css';

// "Thuộc" chỉ khi đã thử ít nhất 3 lần và đúng từ 80%
function bucket(acc, n) {
  if (n >= 3 && acc >= 80) return 'good';
  if (acc >= 50) return 'mid';
  return 'low';
}

export default function ProgressPage() {
  const { token } = useAuth();
  const { t, lang } = useI18n();
  const scope = useRef(null);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  useDeal(scope);
  useTiltAll(scope);

  const loadStats = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchPracticeStats(token)
      .then(data => setStats(data))
      .catch(err => setError(err))
      .finally(() => setLoading(false));
  }, [token]);

  useEffect(() => {
    let ignore = false;
    fetchPracticeStats(token)
      .then(data => { if (!ignore) setStats(data); })
      .catch(err => { if (!ignore) setError(err); })
      .finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, [token]);

  const summary = stats?.summary || { attempts: 0, correct: 0, accuracy: 0 };
  const byLetter = useMemo(() => {
    const m = Object.create(null);
    (stats?.byLabel || []).forEach(r => { m[r.targetLabel] = r; });
    return m;
  }, [stats]);
  const byLabel = stats?.byLabel || [];
  const learned = LETTERS.filter(letter => {
    const row = byLetter[letter];
    return !MOTION_LETTERS.includes(letter) && row && bucket(row.accuracy, row.attempts) === 'good';
  }).length;
  const weakest = byLabel.filter(r => LETTERS.includes(r.targetLabel) && !MOTION_LETTERS.includes(r.targetLabel)
    && r.attempts > 0 && bucket(r.accuracy, r.attempts) !== 'good').slice(0, 6);
  const recent = stats?.recent || [];
  const locale = lang === 'vi' ? 'vi-VN' : 'en-US';

  return (
    <div className="page pg" ref={scope}>
      <div className="wb-head" data-deal>
        <div>
          <p className="eyebrow">{t('home.edition')}</p>
          <h1>{t('progress.title')}</h1>
          <p className="pg-lead">{t('progress.lead')}</p>
        </div>
        <button className="btn btn-sm" onClick={loadStats} disabled={loading}>
          <RefreshCw size={16} className={loading ? 'wb-spin' : ''} aria-hidden="true" /> {t('progress.refresh')}
        </button>
      </div>

      <VoiceSettings />

      {error && <p className="error-note" role="alert"><AlertCircle size={18} aria-hidden="true" /> {errText(t, error)}</p>}

      <ProgressRewards />

      {loading && !stats ? (
        <p className="pg-empty" role="status">{t('common.loading')}</p>
      ) : stats && (<>

      <section className="pg-summary paper" data-deal data-tilt>
        {[
          [t('progress.attempts'), summary.attempts],
          [t('progress.correct'), summary.correct],
          [t('progress.accuracy'), `${summary.accuracy}%`],
          [t('progress.learned'), `${learned}/${LETTERS.length - MOTION_LETTERS.length}`],
        ].map(([label, value]) => (
          <div key={label} className="pg-stat">
            <span className="label">{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </section>

      <section data-deal>
        <h2 className="pg-h2">{t('progress.mapTitle')}</h2>
        <p className="pg-legend">{t('progress.legend')}</p>
        <div className="pg-map">
          {LETTERS.map(l => {
            const r = byLetter[l];
            const tried = r && r.attempts > 0;
            const motion = !tried && MOTION_LETTERS.includes(l);
            const b = tried ? bucket(r.accuracy, r.attempts) : motion ? 'motion' : 'none';
            const untried = motion ? t('progress.motion') : t('progress.notTried');
            return (
              <Link
                key={l}
                to={`/practice?letter=${l}`}
                className={`pg-cell is-${b} ${edgeClass(l)}`}
                style={{ '--fill': tried ? r.accuracy / 100 : 0 }}
                aria-label={`${l}: ${tried ? `${r.accuracy}%, ${t('progress.timesRight', { c: r.correct, n: r.attempts })}` : untried}`}
              >
                <span className="pg-cell-fill" aria-hidden="true" />
                <span className="pg-cell-letter">{l}</span>
                <span className="pg-cell-meta">
                  {b === 'good' && <CheckCircle2 size={14} aria-hidden="true" />}
                  {b === 'low' && <XCircle size={14} aria-hidden="true" />}
                  {motion && <Move size={14} aria-hidden="true" />}
                  {tried ? `${r.accuracy}%` : motion ? <span className="pg-cell-motion">{untried}</span> : '—'}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="pg-two">
        <div className="pg-panel paper" data-deal data-tilt>
          <h2>{t('progress.weakTitle')}</h2>
          {weakest.length === 0 ? (
            <p className="pg-empty">{t(byLabel.length > 0 ? 'progress.weakNone' : 'progress.weakEmpty')}</p>
          ) : (
            <ul className="pg-weak">
              {weakest.map(r => (
                <li key={r.targetLabel}>
                  <span className={`tile pg-weak-tile ${edgeClass(r.targetLabel)}`}>{r.targetLabel}</span>
                  <div className="pg-weak-body">
                    <div className="pg-weak-top">
                      <span>{t('progress.timesRight', { c: r.correct, n: r.attempts })}</span>
                      <strong>{r.accuracy}%</strong>
                    </div>
                    <div className="pg-meter"><i style={{ width: `${r.accuracy}%` }} className={`is-${bucket(r.accuracy, r.attempts)}`} /></div>
                  </div>
                  <Link className="btn btn-ghost btn-sm" to={`/practice?letter=${r.targetLabel}`}>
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
              {recent.map((r, i) => (
                <li key={`${r.createdAt}-${i}`}>
                  <span className={`pg-recent-mark ${r.isCorrect ? 'is-ok' : 'is-bad'}`}>
                    {r.isCorrect ? <CheckCircle2 size={18} aria-hidden="true" /> : <XCircle size={18} aria-hidden="true" />}
                  </span>
                  <strong className="pg-recent-letter">{r.targetLabel}</strong>
                  <span className="pg-recent-saw">{t('progress.saw', { l: r.predictedLabel })}</span>
                  <time className="pg-recent-time" dateTime={r.createdAt}>
                    {r.createdAt ? new Date(r.createdAt).toLocaleString(locale, { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : ''}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      </>)}
    </div>
  );
}
