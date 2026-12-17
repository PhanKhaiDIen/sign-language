import { Link } from 'react-router-dom';
import { ArrowRight, Move } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { edgeClass, MOTION_LETTERS } from '../utils/letters';
import HandShape from './HandShape';

// Two-sided letter tile: letter on front, mirrored handshape + CTA on flip.
// Motion letters (J, Z) link to the Guide motion section instead of a disabled Practice letter.
export default function FlipTile({ letter, className = '' }) {
  const { t } = useI18n();
  const isMotion = MOTION_LETTERS.includes(letter);
  const to = isMotion ? '/guide#motion-letters' : `/practice?letter=${letter}`;
  const label = isMotion ? `${letter} — ${t('progress.motion')}` : t('guide.practiceLetter', { l: letter });

  return (
    <Link
      to={to}
      className={`ftile ${className}`}
      aria-label={label}
    >
      <span className="ftile-inner">
        <span className={`ftile-face tile ${edgeClass(letter)}`}>
          {letter}
          {isMotion && <span className="ftile-motion-dot" aria-hidden="true"><Move size={11} /></span>}
        </span>
        <span className="ftile-face ftile-back" aria-hidden="true">
          <HandShape letter={letter} />
          <span>
            {isMotion ? t('learn.motionBadge') : t('progress.practiceIt')}{' '}
            <ArrowRight size={12} style={{ display: 'inline', verticalAlign: '-2px' }} />
          </span>
        </span>
      </span>
    </Link>
  );
}
