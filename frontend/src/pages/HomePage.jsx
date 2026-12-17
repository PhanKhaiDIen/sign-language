import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Hand, Move, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useHandPreference } from '../context/HandPreferenceContext';
import { useI18n } from '../i18n/I18nContext';
import { LETTERS } from '../utils/handFeatures';
import { edgeClass, MOTION_LETTERS } from '../utils/letters';
import HandShape from '../components/HandShape';
import RevealLink from '../components/RevealLink';
import './HomePage.css';

const IMG = (name) => `/images/edition/${name}.webp`;

const HERO_PREVIEW_LETTERS = ['A', 'S', 'L'];

const PILLARS = [
  { num: 'I', key: 'ch1', img: 'alphabet', pos: '50% 45%' },
  { num: 'II', key: 'ch2', img: 'camera', pos: '72% 45%' },
  { num: 'III', key: 'ch3', img: 'hold', pos: '70% 45%' },
  { num: 'IV', key: 'ch4', img: 'progress', pos: '62% 45%' },
];

export default function HomePage() {
  const { user } = useAuth();
  const { t } = useI18n();
  const { isLeft, setHand } = useHandPreference();
  const [activeLetter, setActiveLetter] = useState('A');

  const isMotion = MOTION_LETTERS.includes(activeLetter);

  const stats = [
    { val: t('home.stat1Val'), label: t('home.stat1Label') },
    { val: t('home.stat2Val'), label: t('home.stat2Label') },
    { val: t('home.stat3Val'), label: t('home.stat3Label') },
  ];

  function inspectFromPreview(letter) {
    setActiveLetter(letter);
    const deck = document.getElementById('specimen-deck');
    if (deck) deck.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <div className="ed home">
      {/* Section 1: Luminous Architectural Hero */}
      <section className="home-hero" aria-labelledby="home-hero-title">
        <div className="home-wrap home-hero-grid">
          <div className="home-hero-copy">
            <p className="home-badge">
              <span className="home-badge-dot" aria-hidden="true" />
              {t('home.badge')}
            </p>
            <h1 id="home-hero-title" className="home-title">
              {t('home.heroTitle')}
            </h1>
            <p className="home-sub">{t('home.heroSub')}</p>

            <div className="home-actions">
              {user ? (
                <>
                  <Link to="/learn" className="pill pill-gold">
                    {t('home.start')} <ArrowRight size={18} aria-hidden="true" />
                  </Link>
                  <Link to="/guide" className="pill home-pill-sec">
                    {t('home.guide')}
                  </Link>
                </>
              ) : (
                <>
                  <RevealLink to="/predictor" className="pill pill-gold">
                    {t('home.tryNow')} <ArrowRight size={18} aria-hidden="true" />
                  </RevealLink>
                  <RevealLink to="/register" className="pill home-pill-sec">
                    {t('home.startFree')}
                  </RevealLink>
                </>
              )}
            </div>

            <dl className="home-stats">
              {stats.map((s) => (
                <div key={s.label} className="home-stat">
                  <dt className="home-stat-label">{s.label}</dt>
                  <dd className="home-stat-val">{s.val}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="home-hero-visual">
            <div className="home-stage">
              <div className="home-photo-frame">
                <img
                  className="home-hero-photo"
                  src={IMG('hero')}
                  alt=""
                  fetchPriority="high"
                />
              </div>

              <div className="home-preview-card paper">
                <div className="home-preview-head">
                  <span className="home-preview-status">
                    <span className="home-live-dot" aria-hidden="true" />
                    {t('home.livePreview')}
                  </span>
                  <span className="home-preview-hand">
                    <Hand size={14} aria-hidden="true" className={isLeft ? 'home-icon-flip' : ''} />
                    {t(isLeft ? 'nav.handLeft' : 'nav.handRight')}
                  </span>
                </div>

                <div className="home-asl-row">
                  {HERO_PREVIEW_LETTERS.map((letter, idx) => (
                    <button
                      key={letter}
                      type="button"
                      className={`home-asl-chip ${edgeClass(letter)}`}
                      style={{ '--i': idx }}
                      onClick={() => inspectFromPreview(letter)}
                      aria-label={t('guide.selectedLetter', { l: letter })}
                    >
                      <span className="home-asl-mat">
                        <HandShape letter={letter} className="home-asl-hand" />
                      </span>
                      <span className="home-asl-letter">{letter}</span>
                    </button>
                  ))}
                </div>

                <p className="home-preview-privacy">
                  <ShieldCheck size={16} aria-hidden="true" />
                  <span>{t('home.privacy')}</span>
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: 4-Pillar Architectural Bento Showcase */}
      <section className="home-pillars" aria-labelledby="home-pillars-title">
        <div className="home-wrap">
          <header className="home-section-head">
            <p className="eyebrow">{t('home.chapters')}</p>
            <h2 id="home-pillars-title" className="home-section-title">
              {t('home.pillarsTitle')}
            </h2>
            <p className="home-section-lead">{t('home.pillarsLead')}</p>
          </header>

          <div className="home-bento">
            {PILLARS.map(({ num, key, img, pos }) => (
              <article key={key} className="home-bento-card paper" aria-labelledby={`pillar-${key}`}>
                <div className="home-bento-media">
                  <img
                    src={IMG(img)}
                    alt=""
                    loading="lazy"
                    style={{ objectPosition: pos }}
                  />
                  <span className="home-bento-num" aria-hidden="true">{num}</span>
                </div>
                <div className="home-bento-body">
                  <div className="home-bento-kicker">
                    <span className="home-bento-roman">{num}</span>
                    <span className="home-bento-rule" aria-hidden="true" />
                  </div>
                  <h3 id={`pillar-${key}`}>{t(`home.${key}`)}</h3>
                  <p>{t(`home.${key}d`)}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Section 3: Interactive 26-Letter Specimen Deck */}
      <section id="specimen-deck" className="home-deck-band" aria-labelledby="home-deck-title">
        <div className="home-wrap">
          <div className="home-deck-head">
            <div>
              <p className="eyebrow">{t('home.deckTitle')}</p>
              <h2 id="home-deck-title" className="home-section-title">
                {t('home.endTitle')}
              </h2>
              <p className="home-section-lead">{t('home.deckLead')}</p>
            </div>

            <div className="home-hand-seg" role="group" aria-label={t('nav.handToggle')}>
              <button
                type="button"
                className={!isLeft ? 'is-on' : ''}
                aria-pressed={!isLeft}
                onClick={() => setHand('right')}
              >
                <Hand size={16} aria-hidden="true" />
                {t('nav.handRight')}
              </button>
              <button
                type="button"
                className={isLeft ? 'is-on' : ''}
                aria-pressed={isLeft}
                onClick={() => setHand('left')}
              >
                <Hand size={16} aria-hidden="true" className="home-icon-flip" />
                {t('nav.handLeft')}
              </button>
            </div>
          </div>

          <div className="home-deck-layout">
            <div className="home-specimen-grid" role="group" aria-label={t('home.deckTitle')}>
              {LETTERS.map((letter) => {
                const selected = activeLetter === letter;
                const motion = MOTION_LETTERS.includes(letter);
                return (
                  <button
                    key={letter}
                    type="button"
                    className={`home-specimen-btn ${edgeClass(letter)} ${selected ? 'is-selected' : ''}`}
                    aria-pressed={selected}
                    aria-label={
                      motion
                        ? `${letter} — ${t('learn.motionBadge')}`
                        : t('guide.selectedLetter', { l: letter })
                    }
                    onClick={() => setActiveLetter(letter)}
                  >
                    <span className="home-specimen-char">{letter}</span>
                    {motion && (
                      <span className="home-specimen-motion" aria-hidden="true">
                        <Move size={11} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <aside className="home-inspector paper" aria-live="polite">
              <div className="home-inspector-top">
                <span className="eyebrow">{t('guide.selectedLetter', { l: activeLetter })}</span>
                {isMotion ? (
                  <span className="home-motion-pill">
                    <Move size={13} aria-hidden="true" />
                    {t('learn.motionBadge')}
                  </span>
                ) : (
                  <span className="home-hand-pill">
                    {t('practice.handedness', { hand: t(isLeft ? 'nav.handLeft' : 'nav.handRight') })}
                  </span>
                )}
              </div>

              <div className={`home-inspector-stage ${edgeClass(activeLetter)}`}>
                <div className="home-inspector-mat">
                  <HandShape letter={activeLetter} className="home-inspector-hand" />
                </div>
                <div className="home-inspector-glyph" aria-hidden="true">
                  {activeLetter}
                </div>
              </div>

              <p className="home-inspector-tip">{t(`voice.hints.${activeLetter}`)}</p>

              <div className="home-inspector-foot">
                {isMotion ? (
                  <Link to="/guide#motion-letters" className="btn home-inspector-cta">
                    {t('guide.motionTitle')} <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                ) : user ? (
                  <Link to={`/practice?letter=${activeLetter}`} className="btn btn-sun home-inspector-cta">
                    {t('guide.practiceLetter', { l: activeLetter })} <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                ) : (
                  <Link to="/predictor" className="btn btn-sun home-inspector-cta">
                    {t('home.tryNow')} <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                )}
              </div>
            </aside>
          </div>
        </div>
      </section>

      {/* Section 4: Closing Conversion Band */}
      <section className="home-close-band" aria-labelledby="home-close-eyebrow">
        <div className="home-wrap">
          <div className="home-close-card paper">
            <div className="home-close-copy">
              <p id="home-close-eyebrow" className="eyebrow">{t('home.edition')}</p>
              <p className="home-close-statement">{t('home.inclusiveSide')}</p>
              <p className="home-close-privacy">
                <ShieldCheck size={18} aria-hidden="true" />
                <span>{t('home.privacy')}</span>
              </p>
            </div>

            <div className="home-close-actions">
              <RevealLink to={user ? '/learn' : '/register'} className="pill pill-gold">
                {user ? t('home.start') : t('home.startFree')} <ArrowRight size={18} aria-hidden="true" />
              </RevealLink>
              <Link to="/guide" className="pill home-pill-sec">
                {t('home.guide')}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
