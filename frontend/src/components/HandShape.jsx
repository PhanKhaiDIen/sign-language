import { useHandPreference } from '../context/HandPreferenceContext';
import { useI18n } from '../i18n/I18nContext';
import { GUIDE_H, GUIDE_W, handCrop } from '../utils/letters';

// ASL handshape illustration cropped from guide sprite; mirrors cleanly for left-handed learners.
export default function HandShape({ letter, className = '', mirrored }) {
  const { t } = useI18n();
  const { isLeft } = useHandPreference();
  const flip = mirrored ?? isLeft;
  const { x, y, w, h } = handCrop(letter);
  return (
    <span
      role="img"
      aria-label={t('practice.handOf', { l: letter })}
      className={`hand ${flip ? 'hand--mirrored' : ''} ${className}`}
      style={{
        aspectRatio: `${w}/${h}`,
        backgroundSize: `${(GUIDE_W / w) * 100}% auto`,
        backgroundPosition: `${(x / (GUIDE_W - w)) * 100}% ${(y / (GUIDE_H - h)) * 100}%`,
      }}
    />
  );
}
