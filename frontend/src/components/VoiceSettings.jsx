import { useVoice } from '../context/VoiceContext';
import { useI18n } from '../i18n/I18nContext';

export default function VoiceSettings() {
  const { t, lang } = useI18n();
  const { available, enabled, rate, updateSettings } = useVoice();
  if (!available) return null;

  return (
    <fieldset className="paper voice-settings">
      <legend>{t('voice.title')}</legend>
      <label>
        <input type="checkbox" checked={enabled}
          onChange={event => updateSettings({ enabled: event.target.checked })} />
        {t('voice.automatic')}
      </label>
      <label>
        <span>{t('voice.rate', { n: new Intl.NumberFormat(lang).format(rate) })}</span>
        <input type="range" min="0.5" max="1.5" step="0.1" value={rate}
          onChange={event => updateSettings({ rate: event.target.valueAsNumber })} />
      </label>
    </fieldset>
  );
}
