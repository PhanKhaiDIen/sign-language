import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useGamification } from '../context/GamificationContext';
import { errText, useI18n } from '../i18n/I18nContext';
import { useHandTracking } from '../hooks/useHandTracking';
import { useIdleNudge } from '../hooks/useIdleNudge';
import { useVoice } from '../context/VoiceContext';
import { CameraTray, FingerHint, Readouts } from '../components/Workbench';
import { useFingerCoach } from '../hooks/useFingerCoach';
import HandShape from '../components/HandShape';
import { completeLesson, fetchPracticeStats, fetchTrainingSamples } from '../services/api';
import { lessonQuestions, lessons, lessonUnlocked, smartReview } from '../utils/curriculum';
import { drawHands, extractFeatures, knnPredict, LETTERS } from '../utils/handFeatures';

const HOLD_FRAMES = 28;
const START = { index: 0, letter: 0, correct: 0, feedback: '' };

function LessonCamera({ dataset, onSign, target }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const hold = useRef({ label: null, frames: 0, blocked: null });
  const [prediction, setPrediction] = useState({});
  const { t } = useI18n();
  const { message, observeHand } = useIdleNudge();
  const targetRef = useRef(target);
  useEffect(() => { targetRef.current = target; }, [target]);
  const finger = useFingerCoach();
  const { run: coachRun } = finger;
  const onResults = useCallback(results => {
    if (!canvasRef.current) return;
    observeHand(results);
    drawHands(canvasRef.current, results);
    const features = extractFeatures(results);
    const { label, distance } = knnPredict(features, dataset);
    coachRun(canvasRef.current, results, features, { target: targetRef.current, label, dataset });
    const state = hold.current;
    if (label !== state.blocked) state.blocked = null;
    const eligible = LETTERS.includes(label) && label !== state.blocked;
    state.frames = eligible ? (label === state.label ? state.frames + 1 : 1) : 0;
    state.label = label;
    setPrediction({ label, distance, frames: state.frames });
    if (state.frames === HOLD_FRAMES) {
      state.blocked = label;
      onSign(label);
    }
  }, [coachRun, dataset, observeHand, onSign]);
  const status = useHandTracking({ videoRef, onResults });
  return (
    <CameraTray videoRef={videoRef} ref={canvasRef} status={status}>
      <Readouts items={[
        { label: t('cam.sees'), value: prediction.label ?? t('cam.none') },
        { label: t('learn.distance'), value: Number.isFinite(prediction.distance) ? prediction.distance.toFixed(3) : '—' },
        { label: t('learn.hold'), value: Math.round((prediction.frames ?? 0) * 100 / HOLD_FRAMES) + '%' },
      ]} />
      <FingerHint fingers={finger.fingers} />
      {message && <p className="voice-idle" role="status">{message}</p>}
    </CameraTray>
  );
}

function Player({ lesson, dataset, prompts }) {
  const { token } = useAuth();
  const { applyResult } = useGamification();
  const { t } = useI18n();
  const { enabled, read, stop } = useVoice();
  const game = useRef(START);
  const [frame, setFrame] = useState(START);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);

  const answer = useCallback(label => {
    const { index, letter, correct } = game.current;
    const word = prompts[index];
    if (!word) return;
    let next;
    if (label === word[letter] && letter + 1 < word.length) {
      next = { index, letter: letter + 1, correct, feedback: 'signed' };
    } else {
      const right = label === word[letter];
      next = {
        index: index + 1, letter: 0, correct: correct + Number(right),
        feedback: right ? 'signed' : label ? 'missed' : 'skipped',
        missedLetter: label && !right ? word[letter] : null,
      };
    }
    game.current = next;
    setFrame(next);
  }, [prompts]);

  async function save() {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    setError(null);
    try {
      const response = await completeLesson(lesson.id, { correct: frame.correct, total: prompts.length }, token);
      applyResult(response);
      setResult(response);
    } catch (err) {
      setError(err);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  const word = prompts[frame.index];
  const prompt = word ? t('voice.prompt', { l: word[frame.letter] }) : '';
  const hint = frame.missedLetter ? t('voice.hint', {
    l: frame.missedLetter, hint: t(`voice.hints.${frame.missedLetter}`),
  }) : '';
  const feedback = frame.feedback === 'signed' ? t('voice.praise')
    : frame.feedback ? t('learn.' + frame.feedback) : '';
  const line = [frame.feedback === 'signed' ? feedback : hint, prompt].filter(Boolean).join(' ');
  const readLine = useEffectEvent(() => read(line));
  useEffect(() => {
    if (!enabled || !line) return;
    const timer = setTimeout(() => readLine(), 0);
    return () => { clearTimeout(timer); stop(); };
  }, [enabled, line, frame, stop]);

  const feedbackText = <p role="status">{[feedback, hint].filter(Boolean).join(' ')}</p>;
  if (!word) return (
    <div className="paper lesson-panel">
      {feedbackText}
      <h2>{t('learn.finished')}</h2>
      <p>{t('learn.accuracy', { n: Math.round(frame.correct * 100 / prompts.length) })}</p>
      {result ? <>
        <p role="status">{t('learn.stars', { n: result.stars })} · {t('v2.xp', { n: result.xpGained })}</p>
        <Link className="btn btn-sun" to="/learn">{t('v2.learn')}</Link>
      </> : <button className="btn btn-sun" onClick={save} disabled={saving}>
        {t(saving ? 'practice.saving' : 'learn.save')}
      </button>}
      {error && <p className="error-note" role="alert">{errText(t, error)}</p>}
    </div>
  );

  return (
    <div className="wb">
      <LessonCamera dataset={dataset} onSign={answer} target={word?.[frame.letter]} />
      <div className="paper lesson-panel">
        <p>{t('practice.of', { i: frame.index + 1, n: prompts.length })}</p>
        <h2>{word}</h2>
        <p>{prompt}</p>
        <HandShape letter={word[frame.letter]} />
        <p>{t('practice.hold')}</p>
        {feedbackText}
        <button className="btn" onClick={() => answer(null)}>{t('practice.next')}</button>
      </div>
    </div>
  );
}

function LessonSetup({ lesson, completed }) {
  const { token } = useAuth();
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [retry, setRetry] = useState(0);
  const initialProgress = useRef(completed);
  useEffect(() => {
    let active = true;
    Promise.all([fetchTrainingSamples(), lesson === smartReview ? fetchPracticeStats(token) : null])
      .then(([dataset, stats]) => {
        if (active) setData({ dataset, prompts: lessonQuestions(lesson, dataset, stats, initialProgress.current) });
      })
      .catch(err => { if (active) setError(err); });
    return () => { active = false; };
  }, [lesson, token, retry]);

  if (error) return <div role="alert">
    <p>{errText(t, error)}</p>
    <button className="btn" onClick={() => { setError(null); setRetry(n => n + 1); }}>{t('learn.retry')}</button>
  </div>;
  if (!data) return <p role="status">{t('common.loading')}</p>;
  if (!data.prompts.length) return <p role="status">{t('learn.noSamples')}</p>;
  return <Player lesson={lesson} {...data} />;
}

export default function LessonPage() {
  const { lessonId } = useParams();
  const { summary, loading, refresh } = useGamification();
  const { t } = useI18n();
  const lesson = lessonId === smartReview.id ? smartReview : lessons.find(item => item.id === lessonId);
  return (
    <div className="page">
      <header className="learn-header">
        <div>
          <h1>{t(lesson ? 'learn.' + lesson.kind : 'learn.notFound')}</h1>
        </div>
        <Link className="btn" to="/learn">{t('v2.learn')}</Link>
      </header>
      {lesson && (loading && !summary ? <p role="status">{t('learn.loading')}</p>
        : !summary ? <div role="alert"><p>{t('learn.loadError')}</p><button className="btn" onClick={refresh}>{t('learn.retry')}</button></div>
        : lessonUnlocked(lesson.id, summary.lessons)
          ? <LessonSetup key={lesson.id} lesson={lesson} completed={summary.lessons} />
          : <p>{t('learn.unlockHint')}</p>)}
    </div>
  );
}
