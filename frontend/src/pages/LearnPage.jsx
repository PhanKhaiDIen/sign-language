import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CaseUpper, Lock, RotateCcw, SpellCheck, Star } from 'lucide-react';
import { useGamification } from '../context/GamificationContext';
import { useI18n } from '../i18n/I18nContext';
import { curriculum, lessons } from '../utils/curriculum';
import './LearnPage.css';

const lessonIcons = { letters: CaseUpper, review: RotateCcw, words: SpellCheck };

function LessonStars({ count, label, showEmpty = false }) {
  return (
    <span className="learn-stars" role="img" aria-label={label}>
      {Array.from({ length: showEmpty ? 3 : count }, (_, index) => (
        <Star key={index} size={14} fill={index < count ? 'currentColor' : 'none'} aria-hidden="true" />
      ))}
    </span>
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
  const currentLesson = summary && lessons.find(lesson => !Object.hasOwn(completed, lesson.id))?.id;

  useEffect(() => {
    if (!currentLesson) return;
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
        <div>
          <p className="eyebrow">{t('home.edition')}</p>
          <h1>{t('learn.title')}</h1>
          <p className="learn-description">{t('learn.description')}</p>
        </div>
        <Link className="btn learn-smart" to="/learn/smart-review">
          <RotateCcw size={18} aria-hidden="true" /> {t('learn.smart')}
        </Link>
      </header>
      {loading && !summary && <p role="status">{t('learn.loading')}</p>}
      {error && <div className="learn-state">
        <p role="alert">{t('learn.loadError')}</p>
        <button type="button" className="btn" onClick={refresh}>{t('learn.retry')}</button>
      </div>}
      {summary && <div className="learn-path">
        {curriculum.map((unit, index) => {
          const unitLabel = t('learn.unit', { n: index + 1 });
          const done = unit.lessons.filter(lesson => Object.hasOwn(completed, lesson.id)).length;
          return (
            <section className="learn-unit" key={unit.id} aria-labelledby={unit.id}>
              <header className="learn-banner">
                <div>
                  <p className="eyebrow">{unitLabel}</p>
                  <h2 id={unit.id}><span className="visually-hidden">{unitLabel}, </span>{unit.range}</h2>
                </div>
                <span className="learn-unit-progress">
                  <span aria-hidden="true">{done}/{unit.lessons.length}</span>
                  <span className="visually-hidden">{t('learn.unitProgress', { done, total: unit.lessons.length })}</span>
                </span>
                {unit.motion.length > 0 && <p className="learn-motion">{t('learn.motion', { l: unit.motion.join(', ') })}</p>}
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
                      className="learn-step"
                      key={lesson.id}
                      ref={isOpen ? openStep : null}
                      onBlur={isOpen ? event => {
                        if (!event.currentTarget.contains(event.relatedTarget)) setOpenLesson(null);
                      } : undefined}
                    >
                      <div className="learn-node-group" ref={isCurrent ? currentNode : null}>
                        {isCurrent && <span className="learn-start-bubble" aria-hidden="true">{t('learn.start')}</span>}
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
                          <Icon size={27} aria-hidden="true" />
                          {state === 'locked' && <span className="learn-lock"><Lock size={13} aria-hidden="true" /></span>}
                        </button>
                        {isComplete && count > 0 && <LessonStars count={count} label={starsLabel} />}
                      </div>
                      {isOpen && (
                        <div className="learn-popover" id={detailsId} ref={popover} role="group" aria-labelledby={titleId}>
                          <h3 id={titleId}>{title}</h3>
                          <p>{t(`learn.${lesson.kind}Description`)}</p>
                          <LessonStars count={count} label={starsLabel} showEmpty />
                          {state === 'locked' ? <p>{t('learn.unlockHint')}</p> : (
                            <Link className="btn learn-action" to={`/learn/${lesson.id}`}>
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
      </div>}
    </div>
  );
}
