import { Hand, Volume2 } from 'lucide-react';
import { useVoice } from '../context/VoiceContext';
import { useHandPreference } from '../context/HandPreferenceContext';
import { useI18n } from '../i18n/I18nContext';

export default function VoiceSettings() {
  const { t, lang } = useI18n();
  const { available, enabled, rate, updateSettings } = useVoice();
  const { hand, setHand } = useHandPreference();

  return (
    <fieldset className="paper voice-settings">
      <legend>{t('v2.preferences')}</legend>
      <div className="voice-controls">
        <div className="voice-hand-group">
          <span className="voice-control" style={{ cursor: 'default' }}>
            <Hand size={17} aria-hidden="true" />
            <span>{t('nav.handToggle')}</span>
          </span>
          <div className="voice-hand-pills" role="group" aria-label={t('nav.handToggle')}>
            <button
              type="button"
              className={hand === 'right' ? 'is-on' : ''}
              aria-pressed={hand === 'right'}
              onClick={() => setHand('right')}
            >
              {t('nav.handRight')}
            </button>
            <button
              type="button"
              className={hand === 'left' ? 'is-on' : ''}
              aria-pressed={hand === 'left'}
              onClick={() => setHand('left')}
            >
              {t('nav.handLeft')}
            </button>
          </div>
        </div>

        {available && (
          <>
            <label className="voice-control">
              <input
                type="checkbox"
                checked={enabled}
                onChange={event => updateSettings({ enabled: event.target.checked })}
              />
              <Volume2 size={17} aria-hidden="true" />
              <span>{t('voice.automatic')}</span>
            </label>
            <label className="voice-control">
              <span>{t('voice.rate', { n: new Intl.NumberFormat(lang).format(rate) })}</span>
              <input
                type="range"
                min="0.5"
                max="1.5"
                step="0.1"
                value={rate}
                onChange={event => updateSettings({ rate: event.target.valueAsNumber })}
              />
            </label>
          </>
        )}
      </div>
    </fieldset>
  );
}
