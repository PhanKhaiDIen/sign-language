import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Camera, Home } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { edgeClass } from '../utils/letters';
import HandShape from '../components/HandShape';
import RevealLink from '../components/RevealLink';

const ACCENT_TILES = [
  { letter: 'A', tilt: '-7deg' },
  { letter: 'S', tilt: '0deg' },
  { letter: 'L', tilt: '7deg' },
];

export default function NotFoundPage() {
  const { t } = useI18n();

  return (
    <div
      className="page"
      style={{
        minHeight: '68svh',
        display: 'grid',
        placeItems: 'center',
        paddingBlock: 'clamp(36px, 6vw, 72px)',
      }}
    >
      <section
        className="paper"
        aria-labelledby="not-found-title"
        style={{
          width: '100%',
          maxWidth: 760,
          padding: 'clamp(28px, 5vw, 56px)',
          border: '1px solid var(--line)',
          boxShadow: 'var(--sh-2)',
          textAlign: 'center',
          display: 'grid',
          justifyItems: 'center',
          gap: 18,
          background:
            'radial-gradient(ellipse 64% 58% at 50% 0%, var(--accent-soft), transparent 68%), var(--paper)',
        }}
      >
        {/* Stylized 404 + Tactile HandShape Accents */}
        <div
          aria-hidden="true"
          style={{
            display: 'grid',
            justifyItems: 'center',
            gap: 14,
            marginBottom: 4,
          }}
        >
          <span
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 'clamp(64px, 14vw, 124px)',
              fontWeight: 800,
              lineHeight: 0.9,
              letterSpacing: '-0.05em',
              color: 'var(--accent)',
              userSelect: 'none',
            }}
          >
            404
          </span>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
            }}
          >
            {ACCENT_TILES.map(({ letter, tilt }) => (
              <span
                key={letter}
                className={edgeClass(letter)}
                style={{
                  width: 64,
                  padding: '8px 6px 6px',
                  borderRadius: 'var(--r-ctl)',
                  background: 'var(--paper-2)',
                  border: '1px solid var(--line)',
                  borderTop: '4px solid var(--edge, var(--accent))',
                  boxShadow: 'var(--sh-1)',
                  display: 'grid',
                  justifyItems: 'center',
                  gap: 4,
                  transform: `rotate(${tilt})`,
                }}
              >
                <span
                  style={{
                    width: 48,
                    height: 44,
                    borderRadius: 8,
                    background: '#EFE9DC',
                    display: 'grid',
                    gridTemplateColumns: '1fr',
                    alignItems: 'center',
                    padding: 5,
                  }}
                >
                  <HandShape letter={letter} />
                </span>
                <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--ink-2)' }}>{letter}</span>
              </span>
            ))}
          </div>
        </div>

        <p className="eyebrow">404</p>
        <h1
          id="not-found-title"
          style={{
            fontSize: 'clamp(30px, 4.5vw, 48px)',
            maxWidth: '18ch',
            color: 'var(--ink)',
          }}
        >
          {t('notFound.title')}
        </h1>
        <p
          style={{
            color: 'var(--ink-2)',
            fontSize: 'clamp(16px, 1.5vw, 18px)',
            maxWidth: '46ch',
          }}
        >
          {t('notFound.lead')}
        </p>

        <div
          style={{
            marginTop: 10,
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: 12,
            width: '100%',
          }}
        >
          <RevealLink to="/" className="pill pill-gold">
            <Home size={18} aria-hidden="true" />
            {t('notFound.home')}
            <ArrowRight size={18} aria-hidden="true" />
          </RevealLink>
          <Link to="/learn" className="btn">
            <BookOpen size={18} aria-hidden="true" />
            {t('v2.learn')}
          </Link>
          <Link to="/predictor" className="btn btn-ghost">
            <Camera size={18} aria-hidden="true" />
            {t('nav.predictor')}
          </Link>
        </div>
      </section>
    </div>
  );
}
