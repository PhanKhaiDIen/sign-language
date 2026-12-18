import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { edgeClass } from '../utils/letters';
import HandShape from './HandShape';

// Ô chữ hai mặt: mặt trước là chữ cái, rê chuột lật sang mặt sau: hình bàn tay + "Luyện →"
export default function FlipTile({ letter, className = '' }) {
  const { t } = useI18n();
  return (
    <Link
      to={`/practice?letter=${letter}`}
      className={`ftile ${className}`}
      aria-label={t('guide.practiceLetter', { l: letter })}
    >
      <span className="ftile-inner">
        <span className={`ftile-face tile ${edgeClass(letter)}`}>{letter}</span>
        <span className="ftile-face ftile-back" aria-hidden="true">
          <HandShape letter={letter} />
          <span>{t('progress.practiceIt')} <ArrowRight size={12} style={{ display: 'inline', verticalAlign: '-2px' }} /></span>
        </span>
      </span>
    </Link>
  );
}
