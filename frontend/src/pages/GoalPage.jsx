import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useGamification } from '../context/GamificationContext';
import { errText, useI18n } from '../i18n/I18nContext';
import { updateSettings } from '../services/api';

import { DAILY_GOALS } from '../utils/gamification';

export default function GoalPage() {
  const { token } = useAuth();
  const { summary, applyResult } = useGamification();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [selected, setSelected] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const pending = useRef(false);
  const goal = selected ?? summary?.dailyGoal.target ?? DAILY_GOALS[0];

  async function save(event) {
    event.preventDefault();
    if (pending.current) return;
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
      <p className="eyebrow">{t('home.edition')}</p>
      <h1>{t('v2.goalTitle')}</h1>
      <form className="paper v2-goal-form" onSubmit={save}>
        <fieldset disabled={saving}>
          <legend>{t('v2.goalLegend')}</legend>
          {DAILY_GOALS.map(value => (
            <label key={value}>
              <input type="radio" name="dailyGoal" checked={goal === value} onChange={() => setSelected(value)} />
              <span>{t(`v2.goal${value}`)}</span>
              <strong>{t('v2.xp', { n: value })}</strong>
            </label>
          ))}
        </fieldset>
        {error && <p className="error-note" role="alert">{errText(t, error)}</p>}
        <button className="btn btn-sun" disabled={saving}>{t(saving ? 'practice.saving' : 'v2.saveGoal')}</button>
      </form>
    </div>
  );
}
