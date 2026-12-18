import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { HelpCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useGamification } from '../context/GamificationContext';
import { useHandPreference } from '../context/HandPreferenceContext';
import { errText, useI18n } from '../i18n/I18nContext';
import { useHandTrackingControl } from '../hooks/useHandTracking';
import { useIdleNudge } from '../hooks/useIdleNudge';
import { useVoice } from '../context/VoiceContext';
import { CameraTray, FingerHint, Readouts } from '../components/Workbench';
import { useFingerCoach } from '../hooks/useFingerCoach';
import HandShape from '../components/HandShape';
import { completeLesson, fetchPracticeStats, fetchTrainingSamples } from '../services/api';
import { lessonQuestions, lessons, lessonUnlocked, smartReview } from '../utils/curriculum';
import { confidenceFromDistance, DIST_THRESHOLD, drawHands, extractFeatures, KNN_K, knnPredict, LETTERS } from '../utils/handFeatures';
import { createMotionTracker, drawMotionTrail } from '../utils/motionRecognizer';
import { MOTION_LETTERS } from '../utils/letters';

const HOLD_MS = 950;
const GRACE_MS = 180;
const HAND_COLORS = { left: '#E9B23A', right: '#5FC2B1', lineWidth: 4, radius: 4 };
const START = { index: 0, letter: 0, correct: 0, feedback: '', missedLetter: null };

function LessonCamera({ dataset, onSign, target }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const hold = useRef({ label: null, startedAt: 0, lastSeenAt: 0, blocked: null });
  const motionRef = useRef(null);
  const [prediction, setPrediction] = useState({ label: null, match: null, pct: 0, blockedSame: false });
  const { t } = useI18n();
  const { hand } = useHandPreference();
  const { message, observeHand } = useIdleNudge();
  const targetRef = useRef(target);
  const handRef = useRef(hand);
  useEffect(() => {
    targetRef.current = target;
    motionRef.current?.reset();
  }, [target]);
  useEffect(() => { handRef.current = hand; }, [hand]);
  const finger = useFingerCoach(hand);
  const { run: coachRun, clear: coachClear } = finger;

  const onResults = useCallback(results => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    observeHand(results);
    drawHands(canvas, results, HAND_COLORS);

    const now = performance.now();
    const curTarget = targetRef.current;
    const preferredHand = handRef.current;
    const isMotionTarget = MOTION_LETTERS.includes(curTarget);

    if (!motionRef.current) motionRef.current = createMotionTracker();
    const motion = motionRef.current.update(results, {
      preferredHand,
      target: isMotionTarget ? curTarget : null,
      now,
    });
    if (motion.trail.length >= 2) drawMotionTrail(canvas, motion.trail, '#2DD4BF');

    if (isMotionTarget) {
      coachClear();
      const pct = Math.round(motion.progress * 100);
      setPrediction(prev =>
        prev.label === (motion.label ?? motion.activeLetter) && prev.pct === pct && !prev.blockedSame
          ? prev
          : { label: motion.label ?? motion.activeLetter, match: motion.confidence || null, pct, blockedSame: false }
      );
      if (motion.label) {
        hold.current.blocked = motion.label;
        onSign(motion.label);
      }
      return;
    }

    const features = extractFeatures(results, { preferredHand });
    const { label, distance } = knnPredict(features, dataset, KNN_K, DIST_THRESHOLD, preferredHand);
    coachRun(canvas, results, features, { target: curTarget, label, dataset });

    const state = hold.current;
    if (label !== state.blocked) state.blocked = null;
    const blockedSame = Boolean(label && label === state.blocked && label === curTarget);
    const eligible = LETTERS.includes(label) && label !== state.blocked;

    let pct = 0;
    if (!eligible) {
      if (state.label && now - state.lastSeenAt <= GRACE_MS && !blockedSame) {
        pct = Math.min(100, Math.round(((now - state.startedAt) / HOLD_MS) * 100));
      } else {
        state.label = null;
        state.startedAt = 0;
      }
    } else {
      if (label === state.label) {
        state.lastSeenAt = now;
      } else {
        state.label = label;
        state.startedAt = now;
        state.lastSeenAt = now;
      }
      const elapsed = now - state.startedAt;
      pct = Math.min(100, Math.round((elapsed / HOLD_MS) * 100));
      if (elapsed >= HOLD_MS) {
        state.blocked = label;
        state.label = null;
        state.startedAt = 0;
        onSign(label);
      }
    }

    const match = Number.isFinite(distance) ? confidenceFromDistance(distance) : null;
    setPrediction(prev =>
      prev.label === label && prev.match === match && prev.pct === pct && prev.blockedSame === blockedSame
        ? prev
        : { label, match, pct, blockedSame }
    );
  }, [coachClear, coachRun, dataset, observeHand, onSign]);

  const { status, retry } = useHandTrackingControl({ videoRef, onResults });
  return (
    <CameraTray videoRef={videoRef} ref={canvasRef} status={status} onRetry={retry}>
      <Readouts items={[
        { label: t('cam.sees'), value: prediction.label ?? t('cam.none') },
        { label: t('learn.match'), value: prediction.match != null ? `${prediction.match}%` : '—' },
        { label: t('learn.hold'), value: `${prediction.pct}%` },
      ]} />
      <FingerHint fingers={finger.fingers} />
      {prediction.blockedSame && <p className="voice-idle" role="status">{t('learn.releaseRepeat')}</p>}
      {!prediction.blockedSame && message && <p className="voice-idle" role="status">{message}</p>}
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
  const [showTip, setShowTip] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const autoSaved = useRef(false);

  const answer = useCallback(label => {
    const { index, letter, correct } = game.current;
    const word = prompts[index];
    if (!word) return;
    let next;
    if (label === null) {
      // Bỏ qua câu hiện tại
      next = { index: index + 1, letter: 0, correct, feedback: 'skipped', missedLetter: null };
    } else if (label === word[letter]) {
      if (letter + 1 < word.length) {
        next = { index, letter: letter + 1, correct, feedback: 'signed', missedLetter: null };
      } else {
        next = { index: index + 1, letter: 0, correct: correct + 1, feedback: 'signed', missedLetter: null };
      }
    } else if (word.length > 1) {
      // Đang đánh vần từ nhiều chữ: cho thử lại đúng chữ bị sai thay vì bỏ cả từ
      next = { index, letter, correct, feedback: 'missed', missedLetter: word[letter] };
    } else {
      next = { index: index + 1, letter: 0, correct, feedback: 'missed', missedLetter: word[letter] };
    }
    game.current = next;
    setFrame(next);
  }, [prompts]);

  const save = useCallback(async () => {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    setError(null);
    try {
      const response = await completeLesson(lesson.id, { correct: game.current.correct, total: prompts.length }, token);
      applyResult(response);
      setResult(response);
    } catch (err) {
      setError(err);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }, [lesson.id, prompts.length, token, applyResult]);

  const word = prompts[frame.index];

  // Tự động lưu ngay khi hoàn thành câu cuối để người học không mất tiến độ
  useEffect(() => {
    if (word || autoSaved.current) return;
    autoSaved.current = true;
    save();
  }, [word, save]);

  const targetLetter = word?.[frame.letter];
  const prompt = targetLetter ? t('voice.prompt', { l: targetLetter }) : '';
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
        <p role="status">{t('learn.stars', { n: result.stars })} · {t('v2.xp', { n: result.xpGained })} · {t('learn.autoSaved')}</p>
        <Link className="btn btn-sun" to="/learn">{t('v2.learn')}</Link>
      </> : saving ? (
        <p role="status">{t('learn.saving')}</p>
      ) : (
        <button type="button" className="btn btn-sun" onClick={save}>{t('learn.saveRetry')}</button>
      )}
      {error && <p className="error-note" role="alert">{errText(t, error)}</p>}
    </div>
  );

  const holdInstruction = targetLetter === 'J' ? t('practice.holdMotionJ')
    : targetLetter === 'Z' ? t('practice.holdMotionZ')
    : t('practice.hold');

  return (
    <div className="wb">
      <LessonCamera dataset={dataset} onSign={answer} target={targetLetter} />
      <div className="paper lesson-panel">
        <p>{t('practice.of', { i: frame.index + 1, n: prompts.length })}</p>
        <h2>{word}</h2>
        <p>{prompt}</p>
        <HandShape letter={targetLetter} />
        <p>{holdInstruction}</p>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setShowTip(s => !s)}
          aria-expanded={showTip}
        >
          <HelpCircle size={16} aria-hidden="true" /> {t(showTip ? 'learn.hideTip' : 'learn.showTip')}
        </button>
        {showTip && <p role="note">{t(`voice.hints.${targetLetter}`)}</p>}
        {feedbackText}
        <button type="button" className="btn" onClick={() => answer(null)}>{t('learn.skip')}</button>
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
    <button type="button" className="btn" onClick={() => { setError(null); setRetry(n => n + 1); }}>{t('learn.retry')}</button>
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
        : !summary ? <div role="alert"><p>{t('learn.loadError')}</p><button type="button" className="btn" onClick={refresh}>{t('learn.retry')}</button></div>
        : lessonUnlocked(lesson.id, summary.lessons)
          ? <LessonSetup key={lesson.id} lesson={lesson} completed={summary.lessons} />
          : <p>{t('learn.unlockHint')}</p>)}
    </div>
  );
}
