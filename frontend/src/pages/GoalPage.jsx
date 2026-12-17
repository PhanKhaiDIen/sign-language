import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Check, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useGamification } from '../context/GamificationContext';
import { errText, useI18n } from '../i18n/I18nContext';
import { updateSettings } from '../services/api';
import { DAILY_GOALS } from '../utils/gamification';

export default function GoalPage() {
  const { token } = useAuth();
  const { summary, loading, error: summaryError, refresh, applyResult } = useGamification();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [selected, setSelected] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const pending = useRef(false);

  const goal = selected ?? summary?.dailyGoal.target ?? DAILY_GOALS[0];

  function handleCancel() {
    if (window.history.state?.idx > 0) {
      navigate(-1);
    } else {
      navigate('/learn');
    }
  }

  async function save(event) {
    event.preventDefault();
    if (pending.current || !summary) return;
    pending.current = true;
    setSaving(true);
    setError(null);
    try {
      applyResult({ summary: await updateSettings({ dailyGoal: goal }, token) });
      navigate('/learn', { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="page v2-goal">
      <header className="v2-goal-head">
        <p className="eyebrow">{t('learn.today')}</p>
        <h1>{t('v2.goalTitle')}</h1>
        {summary && (
          <p className="v2-week-label">
            {t('v2.daily', { xp: summary.dailyGoal.todayXp, target: summary.dailyGoal.target })}
          </p>
        )}
      </header>

      {loading && !summary ? (
        <div className="paper v2-goal-form" role="status">
          <p>{t('common.loading')}</p>
        </div>
      ) : !summary ? (
        <div className="paper v2-goal-form">
          <p className="error-note" role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <span>{summaryError ? errText(t, summaryError) : t('learn.loadError')}</span>
          </p>
          <div className="v2-goal-actions">
            <button type="button" className="btn btn-sun" onClick={refresh}>
              <RefreshCw size={16} aria-hidden="true" /> {t('learn.retry')}
            </button>
            <button type="button" className="btn btn-ghost" onClick={handleCancel}>
              <ArrowLeft size={16} aria-hidden="true" /> {t('v2.cancel')}
            </button>
          </div>
        </div>
      ) : (
        <form className="paper v2-goal-form" onSubmit={save}>
          <fieldset disabled={saving}>
            <legend>{t('v2.goalLegend')}</legend>
            {DAILY_GOALS.map(value => (
              <label key={value} className="v2-goal-option">
                <input
                  type="radio"
                  name="dailyGoal"
                  checked={goal === value}
                  onChange={() => setSelected(value)}
                />
                <span className="v2-goal-copy">
                  <span>{t(`v2.goal${value}`)}</span>
                  <small>{t(`v2.goalMin${value}`)}</small>
                </span>
                <strong className="v2-goal-xp">{t('v2.xp', { n: value })}</strong>
              </label>
            ))}
          </fieldset>

          {error && (
            <p className="error-note" role="alert">
              <AlertCircle size={18} aria-hidden="true" />
              <span>{errText(t, error)}</span>
            </p>
          )}

          <div className="v2-goal-actions">
            <button type="submit" className="btn btn-sun" disabled={saving}>
              <Check size={17} aria-hidden="true" />
              {t(saving ? 'practice.saving' : 'v2.saveGoal')}
            </button>
            <button type="button" className="btn btn-ghost" disabled={saving} onClick={handleCancel}>
              <ArrowLeft size={16} aria-hidden="true" />
              {t('v2.cancel')}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
