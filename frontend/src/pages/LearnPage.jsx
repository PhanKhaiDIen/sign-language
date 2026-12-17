import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  CaseUpper,
  Check,
  ChevronDown,
  Flame,
  Lock,
  Move,
  RotateCcw,
  Sparkles,
  SpellCheck,
  Star,
  Target,
} from 'lucide-react';
import { useGamification } from '../context/GamificationContext';
import { useI18n } from '../i18n/I18nContext';
import { curriculum, lessons } from '../utils/curriculum';
import { STATIC_LETTERS } from '../utils/gamification';
import { LETTERS } from '../utils/handFeatures';
import { MOTION_LETTERS } from '../utils/letters';
import HandShape from '../components/HandShape';
import './LearnPage.css';

const lessonIcons = { letters: CaseUpper, review: RotateCcw, words: SpellCheck };
const STATIC_SET = new Set(STATIC_LETTERS);
const MOTION_SET = new Set(MOTION_LETTERS);
const UNIT_ACCENTS = [
  'var(--g-af)',
  'var(--g-gl)',
  'var(--g-mr)',
  'var(--g-sz)',
  'var(--accent)',
];
const FIRST_LESSON_ID = lessons[0]?.id;

function LessonStars({ count, label, showEmpty = false }) {
  return (
    <span className="learn-stars" role="img" aria-label={label}>
      {Array.from({ length: showEmpty ? 3 : count }, (_, index) => {
        const filled = index < count;
        return (
          <Star
            key={index}
            size={14}
            className={filled ? 'is-filled' : 'is-empty'}
            fill={filled ? 'currentColor' : 'none'}
            aria-hidden="true"
          />
        );
      })}
    </span>
  );
}

// Right rail: Up Next preview, Today's streak & XP goal, and 24-static-letter mastery grid
function LearnSide({ summary, completed, currentLesson }) {
  const { t } = useI18n();
  const [abcExpanded, setAbcExpanded] = useState(true);
  const unitIndex = curriculum.findIndex(u => u.lessons.some(l => l.id === currentLesson));
  const unit = curriculum[unitIndex];
  const next = unit?.lessons.find(l => l.id === currentLesson);
  const learned = new Set(
    lessons
      .filter(l => l.letters && Object.hasOwn(completed, l.id))
      .flatMap(l => l.letters)
      .filter(ch => STATIC_SET.has(ch)),
  );
  const learnedCount = learned.size;
  const staticTotal = STATIC_LETTERS.length;
  const learnedPct = staticTotal ? Math.round((learnedCount / staticTotal) * 100) : 0;
  const stars = Object.values(completed).reduce((n, l) => n + (l.stars ?? 0), 0);
  const { todayXp, target } = summary.dailyGoal;
  const goalMet = todayXp >= target;

  return (
    <aside className="learn-side">
      <section className="learn-card learn-next">
        <div className="learn-card-head">
          <p className="eyebrow">{t('learn.upNext')}</p>
          {unit && (
            <span
              className="learn-unit-chip"
              style={{ '--unit-accent': UNIT_ACCENTS[unitIndex % UNIT_ACCENTS.length] }}
            >
              <i aria-hidden="true" />
              {t('learn.unit', { n: unitIndex + 1 })} · {unit.range}
            </span>
          )}
        </div>
        {next ? (
          <>
            <h2>{t(`learn.${next.kind}`)}</h2>
            <p className="learn-card-sub">{t(`learn.${next.kind}Description`)}</p>
            {next.letters && (
              <div className="learn-next-hands">
                {next.letters.slice(0, 3).map(letter => (
                  <div key={letter} className="learn-next-slot">
                    <HandShape letter={letter} className="learn-next-hand" />
                    <span className="learn-next-letter" aria-hidden="true">{letter}</span>
                  </div>
                ))}
              </div>
            )}
            <Link className="btn btn-sun learn-next-go" to={`/learn/${next.id}`}>
              {t('learn.start')} <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </>
        ) : (
          <>
            <p className="learn-card-sub">{t('learn.allDone')}</p>
            <Link className="btn btn-sun learn-next-go" to="/learn/smart-review">
              <RotateCcw size={17} aria-hidden="true" /> {t('learn.smart')}
            </Link>
          </>
        )}
      </section>

      <section className="learn-card learn-today-card">
        <div className="learn-card-head">
          <p className="eyebrow">{t('learn.today')}</p>
          <Link to="/goal" className="learn-card-link">{t('learn.changeGoal')}</Link>
        </div>
        <div className="learn-today">
          <span className="learn-stat learn-stat-fire">
            <Flame size={17} aria-hidden="true" />
            {t('v2.streak', { n: summary.streak.current })}
          </span>
          <span className="learn-stat learn-stat-xp">
            <Star size={17} aria-hidden="true" />
            {t('v2.level', { n: summary.level })} · {t('v2.xp', { n: summary.xp })}
          </span>
        </div>
        <div className={`learn-goal ${goalMet ? 'is-met' : ''}`}>
          <Target size={18} aria-hidden="true" />
          <progress
            max={target}
            value={Math.min(todayXp, target)}
            aria-label={t('v2.daily', { xp: todayXp, target })}
          />
          <strong>{todayXp}/{target}</strong>
        </div>
      </section>

      <section className={`learn-card learn-abc-card ${abcExpanded ? 'is-open' : 'is-collapsed'}`}>
        <div className="learn-abc-head">
          <button
            type="button"
            className="learn-abc-toggle"
            aria-expanded={abcExpanded}
            aria-controls="learn-abc-panel"
            onClick={() => setAbcExpanded(open => !open)}
          >
            <span className="eyebrow">{t('learn.lettersLearned')}</span>
            <span className="learn-abc-right">
              <strong className="learn-abc-ratio">{learnedCount}/{staticTotal}</strong>
              <ChevronDown size={18} className="learn-abc-chevron" aria-hidden="true" />
            </span>
          </button>
          <div className="learn-abc-bar" aria-hidden="true">
            <i style={{ width: `${learnedPct}%` }} />
          </div>
        </div>

        <div id="learn-abc-panel" className="learn-abc-panel">
          <ul className="learn-abc">
            {LETTERS.map(letter => {
              if (MOTION_SET.has(letter)) {
                return (
                  <li
                    key={letter}
                    className="is-motion"
                    title={`${letter} · ${t('learn.motionBadge')}`}
                    aria-label={`${letter}: ${t('learn.motionBadge')}`}
                  >
                    <span>{letter}</span>
                    <Move size={10} aria-hidden="true" />
                  </li>
                );
              }
              const isLearned = learned.has(letter);
              return (
                <li
                  key={letter}
                  className={isLearned ? 'is-on' : undefined}
                  aria-label={isLearned ? `${letter}: ${t('learn.completed')}` : letter}
                >
                  {letter}
                </li>
              );
            })}
          </ul>
          <div className="learn-abc-notes">
            <span className="learn-card-sub">{t('learn.staticCount', { n: learnedCount })}</span>
            <Link to="/guide#motion-letters" className="learn-motion-badge">
              <Move size={12} aria-hidden="true" />
              {MOTION_LETTERS.join(', ')} · {t('learn.motionBadge')}
            </Link>
          </div>
        </div>

        <p className="learn-card-sub learn-abc-foot">
          {t('learn.lessonsDone', { done: Object.keys(completed).length, total: lessons.length, stars })}
        </p>
      </section>
    </aside>
  );
}

export default function LearnPage() {
  const { t } = useI18n();
  const { summary, loading, error, refresh } = useGamification();
  const [openLesson, setOpenLesson] = useState(null);
  const currentNode = useRef(null);
  const openStep = useRef(null);
  const openTrigger = useRef(null);
  const popover = useRef(null);
  const completed = summary?.lessons ?? {};
  const completedCount = Object.keys(completed).length;
  const isNewLearner = Boolean(summary) && completedCount === 0;
  const currentLesson = summary && lessons.find(lesson => !Object.hasOwn(completed, lesson.id))?.id;
  const showJump = Boolean(currentLesson && currentLesson !== FIRST_LESSON_ID);

  function jumpToCurrent() {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    currentNode.current?.scrollIntoView({
      block: 'center',
      inline: 'nearest',
      behavior: reduceMotion ? 'instant' : 'smooth',
    });
  }

  useEffect(() => {
    // Avoid auto-scroll fighting initial page load on mobile or on Unit 1 Lesson 1
    if (!currentLesson || currentLesson === FIRST_LESSON_ID) return;
    if (window.matchMedia('(max-width: 960px)').matches) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const frame = window.requestAnimationFrame(() => {
      currentNode.current?.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
        behavior: reduceMotion ? 'instant' : 'smooth',
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [currentLesson]);

  useEffect(() => {
    if (!openLesson) return;
    popover.current?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });

    function dismissOutside(event) {
      if (!openStep.current?.contains(event.target)) setOpenLesson(null);
    }

    function dismissOnEscape(event) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (openStep.current?.contains(document.activeElement)) openTrigger.current?.focus();
      setOpenLesson(null);
    }

    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('keydown', dismissOnEscape);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('keydown', dismissOnEscape);
    };
  }, [openLesson]);

  return (
    <div className="page learn-page">
      <header className="learn-header">
        <div className="learn-header-copy">
          <h1>{t('learn.title')}</h1>
          <p className="learn-description">{t('learn.description')}</p>
        </div>
        <div className="learn-header-actions">
          <div className="learn-header-btns">
            {showJump && (
              <button type="button" className="btn btn-ghost btn-sm learn-jump" onClick={jumpToCurrent}>
                <ArrowDown size={16} aria-hidden="true" /> {t('learn.goToCurrent')}
              </button>
            )}
            <Link
              className="btn learn-smart"
              to="/learn/smart-review"
              aria-describedby={isNewLearner ? 'learn-smart-hint' : undefined}
            >
              <RotateCcw size={17} aria-hidden="true" /> {t('learn.smart')}
            </Link>
          </div>
          {isNewLearner && (
            <p id="learn-smart-hint" className="learn-smart-hint">
              <Sparkles size={14} aria-hidden="true" />
              <span>{t('learn.smartNewHint')}</span>
            </p>
          )}
        </div>
      </header>

      {loading && !summary && (
        <div className="paper learn-state" role="status">
          <p>{t('learn.loading')}</p>
        </div>
      )}

      {error && (
        <div className="paper learn-state" role="alert">
          <p className="error-note"><AlertCircle size={18} aria-hidden="true" /> {t('learn.loadError')}</p>
          <button type="button" className="btn btn-sm" onClick={refresh}>{t('learn.retry')}</button>
        </div>
      )}

      {summary && (
        <div className="learn-layout">
          <div className="learn-path">
            {curriculum.map((unit, index) => {
              const unitLabel = t('learn.unit', { n: index + 1 });
              const done = unit.lessons.filter(lesson => Object.hasOwn(completed, lesson.id)).length;
              const pct = unit.lessons.length ? Math.round((done / unit.lessons.length) * 100) : 0;
              const unitDone = done === unit.lessons.length;

              return (
                <section
                  className="learn-unit"
                  key={unit.id}
                  aria-labelledby={unit.id}
                  style={{ '--unit-accent': UNIT_ACCENTS[index % UNIT_ACCENTS.length] }}
                >
                  <header className={`learn-banner ${unitDone ? 'is-complete' : ''}`}>
                    <div className="learn-banner-title">
                      <p className="learn-unit-eyebrow">
                        <i className="learn-unit-dot" aria-hidden="true" />
                        <span>{unitLabel}</span>
                      </p>
                      <h2 id={unit.id}>
                        <span className="visually-hidden">{unitLabel}, </span>
                        {unit.range}
                      </h2>
                    </div>

                    <span className={`learn-unit-progress ${unitDone ? 'is-complete' : ''}`}>
                      {unitDone && <Check size={14} aria-hidden="true" />}
                      <span aria-hidden="true">{done}/{unit.lessons.length}</span>
                      <span className="visually-hidden">
                        {t('learn.unitProgress', { done, total: unit.lessons.length })}
                      </span>
                    </span>

                    <div className="learn-unit-bar" aria-hidden="true">
                      <i style={{ width: `${pct}%` }} />
                    </div>

                    {unit.motion.length > 0 && (
                      <div className="learn-motion">
                        <Link to="/guide#motion-letters" className="learn-motion-badge">
                          <Move size={12} aria-hidden="true" />
                          {unit.motion.join(', ')} · {t('learn.motionBadge')}
                        </Link>
                        <span>{t('learn.motion', { l: unit.motion.join(', ') })}</span>
                      </div>
                    )}
                  </header>

                  <ol className="learn-steps">
                    {unit.lessons.map(lesson => {
                      const isComplete = Object.hasOwn(completed, lesson.id);
                      const isCurrent = currentLesson === lesson.id;
                      const state = isComplete ? 'completed' : isCurrent ? 'current' : 'locked';
                      const count = completed[lesson.id]?.stars ?? 0;
                      const starsLabel = t('learn.stars', { n: count });
                      const title = t(`learn.${lesson.kind}`);
                      const Icon = lessonIcons[lesson.kind];
                      const isOpen = openLesson === lesson.id;
                      const detailsId = `${lesson.id}-details`;
                      const titleId = `${lesson.id}-title`;

                      return (
                        <li
                          className={`learn-step learn-step--${state}`}
                          key={lesson.id}
                          ref={isOpen ? openStep : null}
                          onBlur={isOpen ? event => {
                            if (!event.currentTarget.contains(event.relatedTarget)) setOpenLesson(null);
                          } : undefined}
                        >
                          <div className="learn-node-group" ref={isCurrent ? currentNode : null}>
                            {isCurrent && (
                              <span className="learn-start-bubble" aria-hidden="true">
                                {t('learn.start')}
                              </span>
                            )}
                            <button
                              type="button"
                              ref={isOpen ? openTrigger : null}
                              className={`learn-node learn-node--${state}`}
                              aria-label={`${unitLabel}, ${unit.range}, ${title}, ${t(`learn.${state}`)}`}
                              aria-current={isCurrent ? 'step' : undefined}
                              aria-expanded={isOpen}
                              aria-controls={isOpen ? detailsId : undefined}
                              onClick={() => setOpenLesson(isOpen ? null : lesson.id)}
                            >
                              <Icon size={26} aria-hidden="true" />
                              {state === 'locked' && (
                                <span className="learn-lock" aria-hidden="true">
                                  <Lock size={12} />
                                </span>
                              )}
                            </button>
                            {isComplete && count > 0 && (
                              <div className="learn-stars-pill">
                                <LessonStars count={count} label={starsLabel} />
                              </div>
                            )}
                          </div>

                          {isOpen && (
                            <div
                              className={`learn-popover learn-popover--${state}`}
                              id={detailsId}
                              ref={popover}
                              role="group"
                              aria-labelledby={titleId}
                            >
                              <div className="learn-popover-head">
                                <h3 id={titleId}>{title}</h3>
                                <LessonStars count={count} label={starsLabel} showEmpty />
                              </div>
                              <p>{t(`learn.${lesson.kind}Description`)}</p>
                              {state === 'locked' ? (
                                <p className="learn-popover-lock">
                                  <Lock size={14} aria-hidden="true" />
                                  <span>{t('learn.unlockHint')}</span>
                                </p>
                              ) : (
                                <Link className="btn btn-sun learn-action" to={`/learn/${lesson.id}`}>
                                  {t(isComplete ? 'learn.practiceAgain' : 'learn.start')}
                                  <ArrowRight size={17} aria-hidden="true" />
                                </Link>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </section>
              );
            })}
          </div>

          <LearnSide summary={summary} completed={completed} currentLesson={currentLesson} />
        </div>
      )}
    </div>
  );
}
