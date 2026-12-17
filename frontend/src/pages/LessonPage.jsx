import { useCallback, useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  Hand,
  Lightbulb,
  Lock,
  RefreshCw,
  SkipForward,
  Sparkles,
  Star,
  Volume2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useGamification } from '../context/GamificationContext';
import { useHandPreference } from '../context/HandPreferenceContext';
import { useVoice } from '../context/VoiceContext';
import { errText, useI18n } from '../i18n/I18nContext';
import { useHandTrackingControl } from '../hooks/useHandTracking';
import { useIdleNudge } from '../hooks/useIdleNudge';
import { useFingerCoach } from '../hooks/useFingerCoach';
import { CameraTray, FingerHint, Readouts } from '../components/Workbench';
import HandShape from '../components/HandShape';
import { completeLesson, fetchPracticeStats, fetchTrainingSamples } from '../services/api';
import { curriculum, lessonQuestions, lessons, lessonUnlocked, smartReview } from '../utils/curriculum';
import { STATIC_LETTERS } from '../utils/gamification';
import {
  confidenceFromDistance,
  DIST_THRESHOLD,
  drawHands,
  extractFeatures,
  KNN_K,
  knnPredict,
  LETTERS,
} from '../utils/handFeatures';
import { edgeClass, MOTION_LETTERS } from '../utils/letters';
import './LessonPage.css';

const HOLD_MS = 950;
const GRACE_MS = 180;
const HAND_COLORS = { left: '#E9B23A', right: '#2DD4BF', lineWidth: 4, radius: 4 };
const STATIC_SET = new Set(STATIC_LETTERS);

function createInitialState(length) {
  return {
    index: 0,
    letter: 0,
    outcomes: Array(length).fill(null),
    missedCurrent: false,
    feedback: '',
    missedLetter: null,
    seenWrong: null,
  };
}

function LessonCamera({ dataset, onSign, target, promptKey, onHoldUpdate }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const hold = useRef({ label: null, startedAt: 0, lastSeenAt: 0, blocked: null });
  const lastPublished = useRef({ label: null, matchPct: 0, holdPct: 0, repeatBlocked: false });
  const [prediction, setPrediction] = useState({ label: null, matchPct: 0, holdPct: 0, repeatBlocked: false });
  const { t } = useI18n();
  const { hand, isLeft, toggleHand } = useHandPreference();
  const { message, observeHand } = useIdleNudge();
  const targetRef = useRef(target);
  const onHoldUpdateRef = useRef(onHoldUpdate);

  useEffect(() => { targetRef.current = target; }, [target]);
  useEffect(() => { onHoldUpdateRef.current = onHoldUpdate; }, [onHoldUpdate]);

  // Khi chuyển sang chữ/từ kế tiếp, xoá thanh giữ đang dở nhưng vẫn giữ `blocked` để chống gõ lặp ngoài ý muốn (vd: MOON)
  useEffect(() => {
    hold.current.label = null;
    hold.current.startedAt = 0;
    hold.current.lastSeenAt = 0;
  }, [promptKey]);

  const finger = useFingerCoach(hand);
  const { run: coachRun } = finger;

  const onResults = useCallback(results => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    observeHand(results);
    drawHands(canvas, results, HAND_COLORS);

    const features = extractFeatures(results, { preferredHand: hand });
    const { label, distance } = knnPredict(features, dataset, KNN_K, DIST_THRESHOLD, hand);
    coachRun(canvas, results, features, { target: targetRef.current, label, dataset, preferredHand: hand });

    const now = performance.now();
    const state = hold.current;
    const isStatic = Boolean(label && LETTERS.includes(label) && STATIC_SET.has(label) && !MOTION_LETTERS.includes(label));

    if (!isStatic || label !== state.blocked) state.blocked = null;

    const eligible = isStatic && label !== state.blocked;
    let holdPct;
    let justTriggered = false;

    if (eligible) {
      if (label === state.label) {
        state.lastSeenAt = now;
        const elapsed = now - state.startedAt;
        holdPct = Math.min(100, Math.round((elapsed / HOLD_MS) * 100));
        if (elapsed >= HOLD_MS) {
          state.blocked = label;
          state.label = null;
          state.startedAt = 0;
          state.lastSeenAt = 0;
          holdPct = 0;
          justTriggered = true;
          onSign(label);
        }
      } else if (state.label && now - state.lastSeenAt <= GRACE_MS) {
        holdPct = Math.min(99, Math.round(((state.lastSeenAt - state.startedAt) / HOLD_MS) * 100));
      } else {
        state.label = label;
        state.startedAt = now;
        state.lastSeenAt = now;
        holdPct = 0;
      }
    } else if (state.label && label !== state.blocked && now - state.lastSeenAt <= GRACE_MS) {
      holdPct = Math.min(99, Math.round(((state.lastSeenAt - state.startedAt) / HOLD_MS) * 100));
    } else {
      state.label = null;
      state.startedAt = 0;
      state.lastSeenAt = 0;
      holdPct = 0;
    }

    const rawMatch = label ? confidenceFromDistance(distance) : 0;
    const qMatch = Math.round(rawMatch / 5) * 5;
    const qHold = Math.min(100, Math.round(holdPct / 4) * 4);
    const repeatBlocked = !justTriggered && Boolean(state.blocked && state.blocked === targetRef.current);

    const prev = lastPublished.current;
    if (
      prev.label !== label ||
      prev.matchPct !== qMatch ||
      prev.holdPct !== qHold ||
      prev.repeatBlocked !== repeatBlocked
    ) {
      const next = { label, matchPct: qMatch, holdPct: qHold, repeatBlocked };
      lastPublished.current = next;
      setPrediction(next);
      onHoldUpdateRef.current?.(next);
    }
  }, [coachRun, dataset, hand, observeHand, onSign]);

  const { status, retry } = useHandTrackingControl({ videoRef, onResults });

  const handChip = (
    <button
      type="button"
      className="wb-hud-pill"
      onClick={toggleHand}
      aria-pressed={isLeft}
      aria-label={`${t('nav.handToggle')}: ${t(isLeft ? 'nav.handLeft' : 'nav.handRight')}`}
      title={t('practice.handedness', { hand: t(isLeft ? 'nav.handLeft' : 'nav.handRight') })}
    >
      <Hand size={14} aria-hidden="true" />
      <span>{isLeft ? 'L' : 'R'}</span>
    </button>
  );

  const topBanner = (finger.fingers.length > 0 || message) ? (
    <>
      <FingerHint fingers={finger.fingers} />
      {message && <p className="voice-idle" role="status">{message}</p>}
    </>
  ) : null;

  return (
    <CameraTray
      videoRef={videoRef}
      ref={canvasRef}
      status={status}
      onRetry={retry}
      topRight={handChip}
      topBanner={topBanner}
    >
      <Readouts items={[
        { label: t('cam.sees'), value: prediction.label ?? t('cam.none') },
        {
          label: t('learn.match'),
          value: prediction.label ? `${prediction.matchPct}%` : '—',
          meter: prediction.label ? prediction.matchPct : 0,
        },
        {
          label: t('learn.hold'),
          value: `${prediction.holdPct}%`,
          meter: prediction.holdPct,
        },
      ]} />
    </CameraTray>
  );
}

function Player({ lesson, dataset, prompts }) {
  const { token } = useAuth();
  const { applyResult } = useGamification();
  const { t } = useI18n();
  const { available: voiceAvailable, enabled: voiceEnabled, read, stop } = useVoice();
  const tipId = useId();

  const game = useRef(createInitialState(prompts.length));
  const [frame, setFrame] = useState(() => createInitialState(prompts.length));
  const [tipOpen, setTipOpen] = useState(false);
  const [liveHud, setLiveHud] = useState({ label: null, holdPct: 0, repeatBlocked: false });
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [saveAttempt, setSaveAttempt] = useState(0);
  const savePromiseRef = useRef({ attempt: -1, promise: null });

  const handleHoldUpdate = useCallback(({ label, holdPct, repeatBlocked }) => {
    setLiveHud(prev => (
      prev.label === label && prev.holdPct === holdPct && prev.repeatBlocked === repeatBlocked
        ? prev
        : { label, holdPct, repeatBlocked }
    ));
  }, []);

  const answer = useCallback(label => {
    const cur = game.current;
    const word = prompts[cur.index];
    if (!word) return;
    const targetLetter = word[cur.letter];

    if (label === targetLetter) {
      let next;
      if (cur.letter + 1 < word.length) {
        next = {
          ...cur,
          letter: cur.letter + 1,
          feedback: 'signed',
          missedLetter: null,
          seenWrong: null,
        };
      } else {
        const nextOutcomes = [...cur.outcomes];
        nextOutcomes[cur.index] = cur.missedCurrent ? 'retried' : 'clean';
        next = {
          index: cur.index + 1,
          letter: 0,
          outcomes: nextOutcomes,
          missedCurrent: false,
          feedback: 'signed',
          missedLetter: null,
          seenWrong: null,
        };
      }
      game.current = next;
      setFrame(next);
      setTipOpen(false);
      setLiveHud(prev => ({ ...prev, holdPct: 0 }));
      return;
    }

    // Sai ký hiệu: giữ nguyên chữ hiện tại (không làm hỏng cả từ), tự mở gợi ý để người học chỉnh tay và thử lại
    const next = {
      ...cur,
      missedCurrent: true,
      feedback: 'missed',
      missedLetter: targetLetter,
      seenWrong: label,
    };
    game.current = next;
    setFrame(next);
    setTipOpen(true);
    setLiveHud(prev => ({ ...prev, holdPct: 0 }));
  }, [prompts]);

  const skipPrompt = useCallback(() => {
    const cur = game.current;
    if (cur.index >= prompts.length) return;
    const nextOutcomes = [...cur.outcomes];
    if (nextOutcomes[cur.index] !== 'clean') nextOutcomes[cur.index] = 'skipped';
    const next = {
      index: cur.index + 1,
      letter: 0,
      outcomes: nextOutcomes,
      missedCurrent: false,
      feedback: 'skipped',
      missedLetter: null,
      seenWrong: null,
    };
    game.current = next;
    setFrame(next);
    setTipOpen(false);
    setLiveHud(prev => ({ ...prev, holdPct: 0, repeatBlocked: false }));
  }, [prompts.length]);

  const previousPrompt = useCallback(() => {
    const cur = game.current;
    if (cur.index <= 0) return;
    const next = {
      ...cur,
      index: cur.index - 1,
      letter: 0,
      missedCurrent: false,
      feedback: '',
      missedLetter: null,
      seenWrong: null,
    };
    game.current = next;
    setFrame(next);
    setTipOpen(false);
    setLiveHud(prev => ({ ...prev, holdPct: 0, repeatBlocked: false }));
  }, []);

  const word = prompts[frame.index];
  const finished = !word;
  const correctCount = frame.outcomes.filter(o => o === 'clean').length;
  const accuracy = prompts.length ? Math.round((correctCount * 100) / prompts.length) : 0;
  const saving = finished && !result && !error;

  // Tự động lưu ngay khi hoàn thành tất cả câu hỏi (an toàn với StrictMode: tái dùng promise đang chạy)
  useEffect(() => {
    if (!finished || result) return;
    let active = true;
    if (savePromiseRef.current.attempt !== saveAttempt) {
      savePromiseRef.current = {
        attempt: saveAttempt,
        promise: completeLesson(lesson.id, { correct: correctCount, total: prompts.length }, token),
      };
    }
    savePromiseRef.current.promise
      .then(response => {
        if (!active) return;
        applyResult(response);
        setResult(response);
      })
      .catch(err => {
        if (!active) return;
        setError(err);
      });
    return () => { active = false; };
  }, [applyResult, correctCount, finished, lesson.id, prompts.length, result, saveAttempt, token]);

  function retrySave() {
    setError(null);
    setSaveAttempt(n => n + 1);
  }

  const targetLetter = word ? word[frame.letter] : null;
  const prompt = targetLetter ? t('voice.prompt', { l: targetLetter }) : '';
  const hint = frame.missedLetter
    ? t('voice.hint', { l: frame.missedLetter, hint: t(`voice.hints.${frame.missedLetter}`) })
    : '';
  const feedbackCopy = frame.feedback === 'signed'
    ? t('voice.praise')
    : frame.feedback === 'missed'
      ? [t('learn.missed'), frame.seenWrong ? t('practice.wrongSaw', { l: frame.seenWrong }) : ''].filter(Boolean).join(' · ')
      : frame.feedback === 'skipped'
        ? t('learn.skipped')
        : '';

  const voiceLine = finished
    ? `${t('learn.finished')}. ${t('learn.accuracy', { n: accuracy })}.`
    : frame.feedback === 'missed'
      ? hint
      : [frame.feedback === 'signed' ? t('voice.praise') : '', prompt].filter(Boolean).join(' ');

  const readLine = useEffectEvent(() => read(voiceLine));
  useEffect(() => {
    if (!voiceEnabled || !voiceLine) return;
    const timer = setTimeout(() => readLine(), 0);
    return () => { clearTimeout(timer); stop(); };
  }, [voiceEnabled, voiceLine, frame, stop]);

  const lessonIdx = lessons.findIndex(item => item.id === lesson.id);
  const nextLesson = lessonIdx >= 0 && lessonIdx + 1 < lessons.length ? lessons[lessonIdx + 1] : null;

  if (finished) {
    const stars = result?.stars ?? 0;
    return (
      <div className="paper lp-complete">
        <div className="lp-complete-badge" aria-hidden="true">
          <Sparkles size={28} />
        </div>
        <h2>{t('learn.finished')}</h2>

        {result && (
          <div className="lp-complete-stars" role="img" aria-label={t('learn.stars', { n: stars })}>
            {[0, 1, 2].map(i => (
              <Star
                key={i}
                size={34}
                fill={i < stars ? 'currentColor' : 'none'}
                className={i < stars ? '' : 'is-empty'}
                aria-hidden="true"
              />
            ))}
          </div>
        )}

        <div className="lp-complete-metrics">
          <span className="lp-metric-pill">{t('learn.accuracy', { n: accuracy })}</span>
          {result && (
            <>
              <span className="lp-metric-pill">{t('v2.xp', { n: result.xpGained })}</span>
              <span className="lp-metric-pill lp-metric-pill--ok" role="status">
                <CheckCircle2 size={15} aria-hidden="true" /> {t('learn.autoSaved')}
              </span>
            </>
          )}
        </div>

        {saving && (
          <p className="lp-save-status" role="status">
            <RefreshCw size={16} className="wb-spin" aria-hidden="true" /> {t('learn.saving')}
          </p>
        )}

        {error && (
          <>
            <p className="error-note" role="alert">
              <AlertTriangle size={18} aria-hidden="true" />
              <span>{errText(t, error)}</span>
            </p>
            <button type="button" className="btn btn-sun" onClick={retrySave}>
              <RefreshCw size={16} aria-hidden="true" /> {t('learn.saveRetry')}
            </button>
          </>
        )}

        <div className="lp-complete-actions">
          {nextLesson && (
            <Link className="btn btn-sun" to={`/learn/${nextLesson.id}`}>
              {t('learn.upNext')}: {t('learn.' + nextLesson.kind)} <ArrowRight size={17} aria-hidden="true" />
            </Link>
          )}
          <Link className={`btn ${nextLesson ? '' : 'btn-sun'}`} to="/learn">
            <ArrowLeft size={16} aria-hidden="true" /> {t('learn.backToPath')}
          </Link>
        </div>
      </div>
    );
  }

  const progressPct = Math.round((frame.index / prompts.length) * 100);
  const isWord = word.length > 1;
  const isMatching = liveHud.label === targetLetter;

  return (
    <>
      <div className="lp-progress-wrap">
        <div
          className="lp-progress-track"
          role="progressbar"
          aria-label={t('learn.' + lesson.kind)}
          aria-valuenow={frame.index + 1}
          aria-valuemin={1}
          aria-valuemax={prompts.length}
        >
          <span className="lp-progress-fill" style={{ width: `${Math.max(4, progressPct)}%` }} />
        </div>
        <span className="lp-progress-count">{t('practice.of', { i: frame.index + 1, n: prompts.length })}</span>
      </div>

      <div className="wb">
        <LessonCamera
          dataset={dataset}
          onSign={answer}
          target={targetLetter}
          promptKey={`${frame.index}:${frame.letter}`}
          onHoldUpdate={handleHoldUpdate}
        />

        <div className={`paper lesson-panel edge ${edgeClass(targetLetter)}`}>
          <div className="lp-card-top">
            <span className="label">{t('practice.target')}</span>
            {voiceAvailable && (
              <button
                type="button"
                className="btn btn-ghost btn-sm lp-speak-btn"
                onClick={() => read(tipOpen ? `${prompt} ${t(`voice.hints.${targetLetter}`)}` : prompt)}
                aria-label={prompt}
                title={prompt}
              >
                <Volume2 size={15} aria-hidden="true" />
                <span>{t('predictor.speak')}</span>
              </button>
            )}
          </div>

          {isWord && (
            <ul className="lp-word-tiles" aria-label={word}>
              {[...word].map((ch, i) => {
                const stateClass = i < frame.letter ? 'is-done' : i === frame.letter ? 'is-current' : 'is-upcoming';
                return (
                  <li
                    key={`${i}-${ch}`}
                    className={`lp-word-tile ${stateClass}`}
                    aria-current={i === frame.letter ? 'step' : undefined}
                  >
                    <span>{ch}</span>
                    {i < frame.letter && <Check size={15} aria-hidden="true" />}
                  </li>
                );
              })}
            </ul>
          )}

          <div className={`lp-target-stage ${isMatching ? 'is-matching' : ''}`}>
            <span className="lp-target-letter">{targetLetter}</span>
            <HandShape letter={targetLetter} className="lp-target-hand" />
          </div>

          <p className="lp-prompt-copy">{prompt}</p>

          <div className="lp-hold-block">
            <div className="lp-hold-head">
              <span>{t('practice.hold')}</span>
              <strong>{liveHud.holdPct}%</strong>
            </div>
            <div
              className="lockbar lp-lockbar"
              role="progressbar"
              aria-label={t('learn.hold')}
              aria-valuenow={liveHud.holdPct}
              aria-valuemin={0}
              aria-valuemax={100}
              style={{ '--p': liveHud.holdPct / 100 }}
            >
              <i />
            </div>
          </div>

          {liveHud.repeatBlocked && (
            <p className="info-note lp-repeat-hint" role="status">
              <Hand size={17} aria-hidden="true" />
              <span>{t('learn.releaseRepeat')}</span>
            </p>
          )}

          <div className="lp-tip-wrap">
            <button
              type="button"
              className="btn btn-ghost btn-sm lp-tip-toggle"
              aria-expanded={tipOpen}
              aria-controls={tipId}
              onClick={() => setTipOpen(open => !open)}
            >
              <Lightbulb size={15} aria-hidden="true" />
              <span>{t(tipOpen ? 'learn.hideTip' : 'learn.showTip')}</span>
            </button>
            {tipOpen && (
              <div id={tipId} className="lp-tip-body">
                {t(`voice.hints.${targetLetter}`)}
              </div>
            )}
          </div>

          {feedbackCopy && (
            <div className={`lp-feedback lp-feedback--${frame.feedback}`} role="status">
              {frame.feedback === 'signed' && <CheckCircle2 size={18} aria-hidden="true" />}
              {frame.feedback === 'missed' && <XCircle size={18} aria-hidden="true" />}
              <span>{feedbackCopy}</span>
            </div>
          )}

          <div className="lp-actions">
            {frame.index > 0 && (
              <button type="button" className="btn btn-ghost" onClick={previousPrompt}>
                <ChevronLeft size={17} aria-hidden="true" /> {t('learn.previous')}
              </button>
            )}
            <button type="button" className="btn" onClick={skipPrompt}>
              <SkipForward size={17} aria-hidden="true" /> {t('learn.skip')}
            </button>
          </div>
        </div>
      </div>
    </>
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

  if (error) {
    return (
      <div className="paper lp-state" role="alert">
        <div className="lp-state-icon lp-state-icon--warn"><AlertTriangle size={26} aria-hidden="true" /></div>
        <h2>{t('cam.loadError')}</h2>
        <p>{errText(t, error)}</p>
        <div className="lp-state-actions">
          <button type="button" className="btn btn-sun" onClick={() => { setError(null); setRetry(n => n + 1); }}>
            <RefreshCw size={16} aria-hidden="true" /> {t('learn.retry')}
          </button>
          <Link className="btn btn-ghost" to="/learn">{t('learn.backToPath')}</Link>
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="paper lp-state" role="status">
        <RefreshCw size={26} className="wb-spin" aria-hidden="true" />
        <p>{t('common.loading')}</p>
      </div>
    );
  }
  if (!data.prompts.length) {
    return (
      <div className="paper lp-state" role="status">
        <div className="lp-state-icon"><AlertTriangle size={26} aria-hidden="true" /></div>
        <h2>{t('learn.' + lesson.kind)}</h2>
        <p>{t('learn.noSamples')}</p>
        <div className="lp-state-actions">
          <Link className="btn btn-sun" to="/learn">{t('learn.backToPath')}</Link>
        </div>
      </div>
    );
  }
  return <Player lesson={lesson} {...data} />;
}

export default function LessonPage() {
  const { lessonId } = useParams();
  const { summary, loading, refresh } = useGamification();
  const { t } = useI18n();
  const lesson = lessonId === smartReview.id ? smartReview : lessons.find(item => item.id === lessonId);
  const unitIndex = lesson && lesson !== smartReview
    ? curriculum.findIndex(u => u.lessons.some(item => item.id === lesson.id))
    : -1;
  const unit = unitIndex >= 0 ? curriculum[unitIndex] : null;
  const currentLesson = summary && lessons.find(item => !Object.hasOwn(summary.lessons, item.id));

  return (
    <div className="page lp-page">
      <header className="lp-header">
        <div className="lp-header-left">
          <div className="lp-header-meta">
            {unit && (
              <span className="lp-unit-chip">
                {t('learn.unit', { n: unitIndex + 1 })} · {unit.range}
              </span>
            )}
            {lesson === smartReview && (
              <span className="lp-unit-chip">{t('learn.smart')}</span>
            )}
          </div>
          <h1>{t(lesson ? 'learn.' + lesson.kind : 'learn.notFound')}</h1>
        </div>
        <Link className="btn btn-ghost btn-sm" to="/learn">
          <ArrowLeft size={16} aria-hidden="true" /> {t('learn.backToPath')}
        </Link>
      </header>

      {!lesson ? (
        <div className="paper lp-state" role="alert">
          <div className="lp-state-icon lp-state-icon--warn"><AlertTriangle size={26} aria-hidden="true" /></div>
          <h2>{t('learn.notFound')}</h2>
          <p>{t('notFound.lead')}</p>
          <div className="lp-state-actions">
            <Link className="btn btn-sun" to="/learn">
              <ArrowLeft size={16} aria-hidden="true" /> {t('learn.backToPath')}
            </Link>
          </div>
        </div>
      ) : loading && !summary ? (
        <div className="paper lp-state" role="status">
          <RefreshCw size={26} className="wb-spin" aria-hidden="true" />
          <p>{t('learn.loading')}</p>
        </div>
      ) : !summary ? (
        <div className="paper lp-state" role="alert">
          <div className="lp-state-icon lp-state-icon--warn"><AlertTriangle size={26} aria-hidden="true" /></div>
          <h2>{t('learn.loadError')}</h2>
          <div className="lp-state-actions">
            <button type="button" className="btn btn-sun" onClick={refresh}>
              <RefreshCw size={16} aria-hidden="true" /> {t('learn.retry')}
            </button>
            <Link className="btn btn-ghost" to="/learn">{t('learn.backToPath')}</Link>
          </div>
        </div>
      ) : lessonUnlocked(lesson.id, summary.lessons) ? (
        <LessonSetup key={lesson.id} lesson={lesson} completed={summary.lessons} />
      ) : (
        <div className="paper lp-state">
          <div className="lp-state-icon"><Lock size={26} aria-hidden="true" /></div>
          <h2>{t('learn.locked')}</h2>
          <p>{t('learn.unlockHint')}</p>
          <div className="lp-state-actions">
            {currentLesson && (
              <Link className="btn btn-sun" to={`/learn/${currentLesson.id}`}>
                {t('learn.goToCurrent')} <ArrowRight size={16} aria-hidden="true" />
              </Link>
            )}
            <Link className="btn btn-ghost" to="/learn">{t('learn.backToPath')}</Link>
          </div>
        </div>
      )}
    </div>
  );
}
