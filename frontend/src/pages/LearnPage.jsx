import { Link } from 'react-router-dom';
import { ArrowRight, Check, Lock, RotateCcw } from 'lucide-react';
import { useGamification } from '../context/GamificationContext';
import { useI18n } from '../i18n/I18nContext';
import { curriculum, lessonUnlocked } from '../utils/curriculum';
import './LearnPage.css';

export default function LearnPage() {
  const { t } = useI18n();
  const { summary, loading, error, refresh } = useGamification();
  const completed = summary?.lessons ?? {};

  return (
    <div className="page learn-page">
      <header className="learn-header">
        <div>
          <p className="eyebrow">{t('home.edition')}</p>
          <h1>{t('learn.title')}</h1>
          <p>{t('learn.description')}</p>
        </div>
        <Link className="btn" to="/learn/smart-review">
          <RotateCcw size={18} aria-hidden="true" /> {t('learn.smart')}
        </Link>
      </header>
      {loading && !summary && <p role="status">{t('learn.loading')}</p>}
      {error && <div className="learn-state">
        <p role="alert">{t('learn.loadError')}</p>
        <button className="btn" onClick={refresh}>{t('learn.retry')}</button>
      </div>}
      {summary && <div className="learn-path">
        {curriculum.map((unit, index) => (
          <section className="learn-unit" key={unit.id} aria-labelledby={unit.id}>
            <div>
              <p className="eyebrow">{t('learn.unit', { n: index + 1 })}</p>
              <h2 id={unit.id}>{unit.range}</h2>
              {unit.motion.length > 0 && <p>{t('learn.motion', { l: unit.motion.join(', ') })}</p>}
            </div>
            <ol className="learn-steps">
              {unit.lessons.map(lesson => {
                const progress = completed[lesson.id];
                const label = t(`learn.${lesson.kind}`);
                return (
                  <li key={lesson.id}>
                    {lessonUnlocked(lesson.id, completed) ? (
                      <Link className="learn-step" to={`/learn/${lesson.id}`}>
                        <span>{label}</span>
                        {progress ? <span className="learn-mark" aria-label={t('learn.stars', { n: progress.stars })}>
                          <Check size={18} aria-hidden="true" />
                          <span aria-hidden="true">{'★'.repeat(progress.stars)}{'☆'.repeat(3 - progress.stars)}</span>
                        </span> : <ArrowRight size={18} aria-hidden="true" />}
                      </Link>
                    ) : (
                      <div className="learn-step learn-locked">
                        <span>{label}</span>
                        <span className="learn-mark"><Lock size={16} aria-hidden="true" /> {t('learn.locked')}</span>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>}
    </div>
  );
}
