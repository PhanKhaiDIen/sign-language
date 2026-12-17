import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowRight, Camera, Hand, Keyboard, Lightbulb, Monitor, Move, Search, X,
} from 'lucide-react';
import { useHandPreference } from '../context/HandPreferenceContext';
import { useI18n } from '../i18n/I18nContext';
import { CONTROL_LABELS, LETTERS } from '../utils/handFeatures';
import { edgeClass, MOTION_LETTERS } from '../utils/letters';
import HandShape from '../components/HandShape';
import './GuidePage.css';

export default function GuidePage() {
  const { t } = useI18n();
  const { isLeft, setHand } = useHandPreference();
  const location = useLocation();
  const [selected, setSelected] = useState('A');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (location.hash === '#motion-letters') {
      const target = document.getElementById('motion-letters');
      if (target) {
        window.requestAnimationFrame(() => {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
    }
  }, [location.hash]);

  const trimmed = query.trim().toLowerCase();
  const filteredLetters = trimmed
    ? LETTERS.filter((letter) => {
        if (trimmed.length === 1 && /^[a-z]$/.test(trimmed)) {
          return letter.toLowerCase() === trimmed;
        }
        const hint = String(t(`voice.hints.${letter}`)).toLowerCase();
        return letter.toLowerCase().includes(trimmed) || hint.includes(trimmed);
      })
    : LETTERS;

  const activeLetter = filteredLetters.includes(selected)
    ? selected
    : (filteredLetters[0] ?? selected);
  const activeIsMotion = MOTION_LETTERS.includes(activeLetter);

  const tips = [
    { icon: Camera, title: t('guide.tip1'), desc: t('guide.tip1d') },
    { icon: Lightbulb, title: t('guide.tip2'), desc: t('guide.tip2d') },
    { icon: Hand, title: t('guide.tip3'), desc: t('guide.tip3d') },
    { icon: Monitor, title: t('guide.tip4'), desc: t('guide.tip4d') },
  ];

  const steps = [t('guide.s1'), t('guide.s2'), t('guide.s3'), t('guide.s4')];

  return (
    <div className="page guide">
      {/* Editorial Header + Full Alphabet Reference Chart */}
      <section className="guide-hero" aria-labelledby="guide-title">
        <div className="guide-hero-copy">
          <p className="eyebrow">{t('nav.guide')}</p>
          <h1 id="guide-title">{t('guide.title')}</h1>
          <p className="guide-lead">{t('guide.lead')}</p>
          <p className="guide-note">{t('guide.aboutAsl')}</p>
          <p className="guide-mirror-pill">
            <Hand size={16} aria-hidden="true" className={isLeft ? 'guide-icon-flip' : ''} />
            <span>{t('guide.mirrorLabel')}</span>
          </p>
        </div>

        <figure className="guide-chart paper">
          <img src="/images/guide.png" alt={t('guide.imgAlt')} />
        </figure>
      </section>

      {/* Interactive 26-Letter Explorer (Visual + Written Finger Placement) */}
      <section className="guide-explorer" aria-labelledby="guide-letters-title">
        <div className="guide-explorer-head">
          <div>
            <p className="eyebrow">{t('guide.lettersTitle')}</p>
            <h2 id="guide-letters-title">{t('guide.tapLetter')}</h2>
          </div>

          <div className="guide-toolbar">
            <div className="guide-search">
              <Search size={18} aria-hidden="true" className="guide-search-icon" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('guide.searchPlaceholder')}
                aria-label={t('guide.searchPlaceholder')}
              />
              {query && (
                <button
                  type="button"
                  className="guide-search-clear"
                  onClick={() => setQuery('')}
                  aria-label={t('predictor.clear')}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="guide-hand-seg" role="group" aria-label={t('nav.handToggle')}>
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
                <Hand size={16} aria-hidden="true" className="guide-icon-flip" />
                {t('nav.handLeft')}
              </button>
            </div>
          </div>
        </div>

        {/* Prominent Letter Studio Card */}
        <div className={`guide-studio paper ${edgeClass(activeLetter)}`} aria-live="polite">
          <div className="guide-studio-media">
            <div className="guide-studio-mat">
              <HandShape letter={activeLetter} className="guide-studio-hand" />
            </div>
          </div>

          <div className="guide-studio-body">
            <div className="guide-studio-meta">
              <span className="eyebrow">{t('guide.selectedLetter', { l: activeLetter })}</span>
              <div className="guide-studio-badges">
                <span className="guide-pill-soft">
                  {t('practice.handedness', { hand: t(isLeft ? 'nav.handLeft' : 'nav.handRight') })}
                </span>
                {activeIsMotion && (
                  <span className="guide-pill-motion">
                    <Move size={13} aria-hidden="true" />
                    {t('learn.motionBadge')}
                  </span>
                )}
              </div>
            </div>

            <div className="guide-studio-heading">
              <span className={`guide-studio-glyph ${edgeClass(activeLetter)}`} aria-hidden="true">
                {activeLetter}
              </span>
              <p className="guide-studio-hint">{t(`voice.hints.${activeLetter}`)}</p>
            </div>

            <div className="guide-studio-foot">
              {activeIsMotion ? (
                <>
                  <p className="guide-studio-motion-note">{t('guide.motionNote')}</p>
                  <a href="#motion-letters" className="btn btn-ghost">
                    {t('guide.motionTitle')} <ArrowRight size={16} aria-hidden="true" />
                  </a>
                </>
              ) : (
                <Link to={`/practice?letter=${activeLetter}`} className="btn btn-sun">
                  {t('guide.practiceLetter', { l: activeLetter })} <ArrowRight size={16} aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* 26-Letter Tactile Grid */}
        {filteredLetters.length > 0 ? (
          <div className="guide-tiles" role="group" aria-label={t('guide.lettersTitle')}>
            {filteredLetters.map((letter) => {
              const isSelected = activeLetter === letter;
              const isMotion = MOTION_LETTERS.includes(letter);
              return (
                <button
                  key={letter}
                  type="button"
                  className={`guide-letter-btn ${edgeClass(letter)} ${isSelected ? 'is-selected' : ''}`}
                  aria-pressed={isSelected}
                  aria-label={
                    isMotion
                      ? `${letter} — ${t('learn.motionBadge')}`
                      : t('guide.selectedLetter', { l: letter })
                  }
                  onClick={() => setSelected(letter)}
                >
                  <span className="guide-letter-char">{letter}</span>
                  {isMotion && (
                    <span className="guide-letter-motion" aria-hidden="true">
                      <Move size={11} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="guide-empty paper" role="status">{t('guide.noMatch')}</p>
        )}
      </section>

      {/* Setup Tips Grid (4 Cards) */}
      <section className="guide-setup" aria-labelledby="guide-setup-title">
        <h2 id="guide-setup-title">{t('guide.setupTitle')}</h2>
        <ul className="guide-tips">
          {tips.map((tip) => (
            <li key={tip.title} className="guide-tip-card paper">
              <span className="guide-tip-icon" aria-hidden="true">
                <tip.icon size={22} aria-hidden="true" />
              </span>
              <div>
                <h3>{tip.title}</h3>
                <p>{tip.desc}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* 4-Step Practice Routine + Controls & Keyboard Card */}
      <section className="guide-two">
        <div className="guide-steps paper">
          <h2>{t('guide.stepsTitle')}</h2>
          <ol>
            {steps.map((step, i) => (
              <li key={i}>
                <span className="guide-step-num" aria-hidden="true">{i + 1}</span>
                <p>{step}</p>
              </li>
            ))}
          </ol>
        </div>

        <div className="guide-controls paper">
          <h2>{t('guide.controlsTitle')}</h2>
          <p className="guide-controls-note">{t('guide.controlsNote')}</p>
          <ul>
            {CONTROL_LABELS.map((c) => (
              <li key={c}>
                <span className="tile edge-ctl guide-ctl-tile">{c}</span>
                <p>{t(`guide.${c}`)}</p>
              </li>
            ))}
          </ul>
          <div className="guide-keyboard-box">
            <Keyboard size={18} aria-hidden="true" />
            <p>{t('guide.keyboardNote')}</p>
          </div>
        </div>
      </section>

      {/* Dedicated #motion-letters Callout Card (J & Z) */}
      <section id="motion-letters" className="guide-motion paper" aria-labelledby="guide-motion-title">
        <div className="guide-motion-copy">
          <span className="guide-pill-motion">
            <Move size={14} aria-hidden="true" />
            {t('learn.motionBadge')}
          </span>
          <h2 id="guide-motion-title">{t('guide.motionTitle')}</h2>
          <p className="guide-motion-desc">{t('guide.motionDesc')}</p>
        </div>

        <div className="guide-motion-cards">
          {MOTION_LETTERS.map((letter) => (
            <div key={letter} className={`guide-motion-item ${edgeClass(letter)}`}>
              <div className="guide-motion-mat">
                <HandShape letter={letter} className="guide-motion-hand" />
              </div>
              <div className="guide-motion-text">
                <strong>{letter}</strong>
                <p>{t(`voice.hints.${letter}`)}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
