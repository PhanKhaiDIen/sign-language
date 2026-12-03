import { useI18n } from '../i18n/I18nContext';
import { GUIDE_H, GUIDE_W, handCrop } from '../utils/letters';

// Hình bàn tay của một chữ, cắt từ bảng chữ cái trong trang Hướng dẫn
export default function HandShape({ letter, className = '' }) {
  const { t } = useI18n();
  const { x, y, w, h } = handCrop(letter);
  return (
    <span
      role="img"
      aria-label={t('practice.handOf', { l: letter })}
      className={`hand ${className}`}
      style={{
        aspectRatio: `${w}/${h}`,
        backgroundSize: `${(GUIDE_W / w) * 100}% auto`,
        backgroundPosition: `${(x / (GUIDE_W - w)) * 100}% ${(y / (GUIDE_H - h)) * 100}%`,
      }}
    />
  );
}
