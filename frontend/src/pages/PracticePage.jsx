import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, HelpCircle, RotateCcw, Shuffle, SkipForward, XCircle } from 'lucide-react';
import { useHandTrackingControl } from '../hooks/useHandTracking';
import { useIdleNudge } from '../hooks/useIdleNudge';
import { fetchTrainingSamples, savePracticeResult } from '../services/api';
import { useGamification } from '../context/GamificationContext';
import { useAuth } from '../context/AuthContext';
import { useHandPreference } from '../context/HandPreferenceContext';
import { errText, useI18n } from '../i18n/I18nContext';
import { useFingerCoach } from '../hooks/useFingerCoach';
import { DIST_THRESHOLD, drawHands, extractFeatures, KNN_K, knnPredict, LETTERS } from '../utils/handFeatures';
import { createMotionTracker, drawMotionTrail } from '../utils/motionRecognizer';
import { edgeClass, MOTION_LETTERS } from '../utils/letters';
import { gsap, reducedMotion, useDeal, useTilt } from '../motion/motion';
import { CameraTray, FlipCard, Readouts, FingerHint } from '../components/Workbench';
import HandShape from '../components/HandShape';
import './PracticePage.css';

const HOLD_MS = 950;         // giữ tay ~1 giây (theo thời gian thực, độc lập FPS)
const GRACE_MS = 180;        // chịu rớt khung hình ngắn
const RESULT_MS = 900;       // thời gian thẻ lật hiện kết quả đúng
const WRONG_MS = 2200;       // kết quả sai đứng lâu hơn để kịp so tay với hình
const STAMP_MS = 320;        // khoảnh khắc đóng dấu trước khi thẻ lật
const HAND_COLORS = { left: '#E9B23A', right: '#5FC2B1', lineWidth: 4, radius: 4 };

function getRandomLetter(letters, currentLetter) {
  if (letters.length <= 1) return letters[0] || 'A';
  let next = currentLetter;
  while (next === currentLetter) {
    next = letters[Math.floor(Math.random() * letters.length)];
  }
  return next;
}

export default function PracticePage() {
  const [params] = useSearchParams();
  const requested = (params.get('letter') || '').toUpperCase();
  const initialLetter = LETTERS.includes(requested) ? requested : 'A';
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    fetchTrainingSamples()
      .then(dataset => { if (active) setData(dataset); })
      .catch(err => { if (active) setLoadError(err); });
    return () => { active = false; };
  }, [retry]);

  const labels = new Set(data?.map(sample => sample.label));
  // Cả 24 chữ tĩnh (từ dataset) và 2 chữ chuyển động J, Z (nhận diện quỹ đạo) đều luyện được
  const practiceLetters = data?.length
    ? LETTERS.filter(letter => labels.has(letter) || MOTION_LETTERS.includes(letter))
    : [];
  if (practiceLetters.length) {
    const target = practiceLetters.includes(initialLetter) ? initialLetter : practiceLetters[0];
    return <PracticeSession key={initialLetter} initialLetter={target} dataset={data} practiceLetters={practiceLetters} />;
  }
  return <div className="page">
    <h1>{t('practice.title')}</h1>
    {loadError ? <>
      <p role="alert">{errText(t, loadError)}</p>
      <button className="btn" onClick={() => { setLoadError(null); setRetry(n => n + 1); }}>{t('learn.retry')}</button>
    </> : <p role="status">{t(data ? 'learn.noSamples' : 'common.loading')}</p>}
  </div>;
}

function PracticeSession({ initialLetter, dataset, practiceLetters }) {
  const { token } = useAuth();
  const { applyResult } = useGamification();
  const { hand } = useHandPreference();
  const { t } = useI18n();
  const scope = useRef(null);
  const cardRef = useRef(null);
  const tiltRef = useRef(null);
  const okPileRef = useRef(null);
  const badPileRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const targetRef = useRef(initialLetter);
  const handRef = useRef(hand);
  useEffect(() => { handRef.current = hand; }, [hand]);
  const holdRef = useRef({ label: null, startedAt: 0, lastSeenAt: 0 });
  const motionRef = useRef(null);
  const lockedRef = useRef(false);        // đang hiện kết quả, tạm dừng nhận diện
  const blockedLabelRef = useRef(null);   // nhãn vừa chấm, phải đổi tư thế mới chấm lại
  const distanceRef = useRef(null);
  const timerRef = useRef(null);
  const stampTimerRef = useRef(null);
  const tossRef = useRef(null);
  const saveRevision = useRef(0);

  const [target, setTarget] = useState(initialLetter);
  const [prediction, setPrediction] = useState(null);
  const [progress, setProgress] = useState(0);
  const [revealed, setRevealed] = useState(false); // thẻ đã lật sang mặt kết quả (sau khi đóng dấu)
  const [feedback, setFeedback] = useState('ready');
  const [lastSeen, setLastSeen] = useState(null);
  const [saveStatus, setSaveStatus] = useState('');
  const [showTip, setShowTip] = useState(false);
  const [stats, setStats] = useState({ correct: 0, attempts: 0, streak: 0 });
  const [byLetter, setByLetter] = useState({});

  useDeal(scope);
  useTilt(tiltRef, { max: 8, glare: false });

  useEffect(() => {
    const els = [cardRef.current, okPileRef.current, badPileRef.current];
    return () => {
      tossRef.current?.kill();
      saveRevision.current += 1;
      gsap.killTweensOf(els);
    };
  }, []);

  useEffect(() => () => { clearTimeout(timerRef.current); clearTimeout(stampTimerRef.current); }, []);

  const resetLockState = useCallback(() => {
    holdRef.current = { label: null, startedAt: 0, lastSeenAt: 0 };
    motionRef.current?.reset();
    lockedRef.current = false;
    setProgress(0);
  }, []);

  const dealIn = useCallback(() => {
    const card = cardRef.current;
    if (!card) return;
    gsap.killTweensOf(card);
    if (reducedMotion()) {
      gsap.set(card, { clearProps: 'transform,opacity' });
      return;
    }
    const inner = card.querySelector('.flip-inner');
    if (inner) {
      inner.style.transition = 'none';
      requestAnimationFrame(() => requestAnimationFrame(() => { inner.style.transition = ''; }));
    }
    gsap.fromTo(card,
      { x: 0, z: -260, y: 60, rotationX: -40, rotationZ: 0, scale: 1, opacity: 0 },
      { z: 0, y: 0, rotationX: 0, opacity: 1, duration: 0.7, ease: 'expo.out', clearProps: 'transform,opacity' });
  }, []);

  const changeTarget = useCallback((letter) => {
    clearTimeout(timerRef.current);
    clearTimeout(stampTimerRef.current);
    tossRef.current?.kill();
    gsap.set([okPileRef.current, badPileRef.current].filter(Boolean), { clearProps: 'transform' });
    saveRevision.current += 1;
    setSaveStatus('');
    setRevealed(false);
    targetRef.current = letter;
    setTarget(letter);
    setFeedback('ready');
    resetLockState();
    dealIn();
  }, [resetLockState, dealIn]);

  const nextTarget = useCallback(() => {
    changeTarget(getRandomLetter(practiceLetters, targetRef.current));
  }, [changeTarget, practiceLetters]);

  function sequentialTarget() {
    const i = practiceLetters.indexOf(targetRef.current);
    changeTarget(practiceLetters[(i + 1) % practiceLetters.length]);
  }

  function resetPractice() {
    setStats({ correct: 0, attempts: 0, streak: 0 });
    setByLetter({});
    setSaveStatus('');
    changeTarget(targetRef.current);
  }

  const tossToPile = useCallback((isCorrect, done) => {
    const card = cardRef.current;
    const pile = (isCorrect ? okPileRef : badPileRef).current;
    if (reducedMotion() || !card || !pile) { done(); return; }
    const a = card.getBoundingClientRect();
    const b = pile.getBoundingClientRect();
    tossRef.current = gsap.timeline({ onComplete: done })
      .to(card, {
        x: b.left + b.width / 2 - (a.left + a.width / 2),
        y: b.top + b.height / 2 - (a.top + a.height / 2),
        rotationZ: isCorrect ? -14 : 14,
        rotationX: 50,
        scale: 0.2,
        opacity: 0,
        duration: 0.55,
        ease: 'power3.in',
      })
      .fromTo(pile, { scale: 1 }, { scale: 1.08, duration: 0.14, yoyo: true, repeat: 1, ease: 'power2.out' });
  }, []);

  const commitAttempt = useCallback((label) => {
    if (lockedRef.current) return;
    lockedRef.current = true;
    blockedLabelRef.current = label;

    const targetLabel = targetRef.current;
    const isCorrect = label === targetLabel;
    setStats(prev => ({
      correct: prev.correct + (isCorrect ? 1 : 0),
      attempts: prev.attempts + 1,
      streak: isCorrect ? prev.streak + 1 : 0,
    }));
    setByLetter(prev => {
      const cur = prev[targetLabel] || { ok: 0, bad: 0 };
      return { ...prev, [targetLabel]: isCorrect ? { ...cur, ok: cur.ok + 1 } : { ...cur, bad: cur.bad + 1 } };
    });
    setLastSeen(label);
    setFeedback(isCorrect ? 'correct' : 'wrong');
    setRevealed(false);
    clearTimeout(stampTimerRef.current);
    stampTimerRef.current = setTimeout(() => setRevealed(true), STAMP_MS);
    setSaveStatus(t('practice.saving'));

    const revision = ++saveRevision.current;
    savePracticeResult({ targetLabel, predictedLabel: label, isCorrect, distance: distanceRef.current }, token)
      .then(result => {
        applyResult(result);
        if (saveRevision.current === revision) setSaveStatus(t('practice.saved'));
      })
      .catch(err => {
        if (saveRevision.current === revision) setSaveStatus(t('practice.saveFail', { e: errText(t, err) }));
      });

    clearTimeout(timerRef.current);
    if (isCorrect) {
      timerRef.current = setTimeout(() => tossToPile(true, nextTarget), RESULT_MS);
    } else {
      timerRef.current = setTimeout(() => { setFeedback('ready'); resetLockState(); }, WRONG_MS);
    }
  }, [applyResult, nextTarget, resetLockState, token, t, tossToPile]);

  const { message, observeHand } = useIdleNudge();
  const finger = useFingerCoach(hand);
  const { run: coachRun, clear: coachClear } = finger;
  const onResults = useCallback((results) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    observeHand(results);
    drawHands(canvas, results, HAND_COLORS);

    if (lockedRef.current) { coachClear(); return; }

    const now = performance.now();
    const preferredHand = handRef.current;
    const curTarget = targetRef.current;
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
      setPrediction(motion.label ?? motion.activeLetter);
      setProgress(motion.progress);
      if (motion.label) {
        distanceRef.current = Number.isFinite(motion.distance) ? motion.distance : 0;
        commitAttempt(motion.label);
      }
      return;
    }

    if (motion.label) {
      distanceRef.current = Number.isFinite(motion.distance) ? motion.distance : 0;
      setPrediction(motion.label);
      setProgress(1);
      commitAttempt(motion.label);
      return;
    }

    const features = extractFeatures(results, { preferredHand });
    const { label, distance: dist } = knnPredict(features, dataset, KNN_K, DIST_THRESHOLD, preferredHand);
    coachRun(canvas, results, features, { target: curTarget, label, dataset });
    distanceRef.current = dist;
    setPrediction(label);

    const scorable = label && LETTERS.includes(label);
    if (!scorable || label !== blockedLabelRef.current) blockedLabelRef.current = null;

    const h = holdRef.current;
    if (!scorable || label === blockedLabelRef.current) {
      if (h.label && now - h.lastSeenAt <= GRACE_MS) return;
      holdRef.current = { label: null, startedAt: 0, lastSeenAt: 0 };
      setProgress(0);
      return;
    }

    if (label === h.label) {
      h.lastSeenAt = now;
    } else {
      h.label = label;
      h.startedAt = now;
      h.lastSeenAt = now;
    }
    const elapsed = now - h.startedAt;
    setProgress(Math.min(elapsed / HOLD_MS, 1));
    if (elapsed >= HOLD_MS) commitAttempt(label);
  }, [coachClear, coachRun, commitAttempt, dataset, observeHand]);

  const { status: camStatus, retry: retryCam } = useHandTrackingControl({ videoRef, onResults });

  const accuracy = stats.attempts > 0 ? Math.round((stats.correct / stats.attempts) * 100) : 0;
  const index = practiceLetters.indexOf(target) + 1;
  const isCorrect = feedback === 'correct';
  const missing = LETTERS.filter(l => !practiceLetters.includes(l));
  const holdInstruction = target === 'J' ? t('practice.holdMotionJ')
    : target === 'Z' ? t('practice.holdMotionZ')
    : t('practice.hold');

  return (
    <div className="page pr-page" ref={scope}>
      <div className="wb-head" data-deal>
        <div>
          <h1>{t('practice.title')}</h1>
        </div>
        <div className="pr-chips">
          <span className="pr-chip">{t('practice.accuracy')} <strong>{accuracy}%</strong></span>
          <span className="pr-chip">{t('practice.streak')} <strong>{stats.streak}</strong></span>
        </div>
      </div>

      <div className="wb">
        <CameraTray videoRef={videoRef} ref={canvasRef} status={camStatus} onRetry={retryCam}>
          <Readouts items={[
            { label: t('cam.sees'), value: prediction ?? t('cam.none') },
          ]} />
          <FingerHint fingers={finger.fingers} />
          {message && <p className="voice-idle" role="status">{message}</p>}
        </CameraTray>

        <div className="wb-side">
          <div className="pr-card-wrap" ref={tiltRef} data-deal>
            <FlipCard
              ref={cardRef}
              flipped={feedback !== 'ready' && revealed}
              className="pr-flip"
              backClass={isCorrect ? 'pr-back-ok' : 'pr-back-bad'}
              front={
                <div className={`pr-card paper edge ${edgeClass(target)} ${feedback === 'ready' ? '' : `is-stamp is-stamp-${feedback}`}`}>
                  <div className="pr-card-top">
                    <span className="label">{t('practice.target')}</span>
                    <span className="label">{t('practice.of', { i: index, n: practiceLetters.length })}</span>
                  </div>
                  <div className={`pr-letter ${prediction === target ? 'is-match' : ''}`}>
                    <span className="pr-ink" style={{ '--p': feedback === 'ready' ? progress : 1 }}>
                      <span className="pr-ink-outline">{target}</span>
                      <span className="pr-ink-fill" aria-hidden="true">{target}</span>
                      <span className="pr-stamp-ring" aria-hidden="true" />
                      {feedback === 'wrong' && (
                        <svg className="pr-cross" viewBox="0 0 100 100" aria-hidden="true">
                          <path d="M18 18 L82 82" /><path d="M82 18 L18 82" />
                        </svg>
                      )}
                    </span>
                    <HandShape letter={target} className="pr-hand" />
                  </div>
                  <p className="pr-hold">{holdInstruction}</p>
                </div>
              }
              back={
                <div className="pr-result">
                  {isCorrect ? <CheckCircle2 size={84} aria-hidden="true" /> : <XCircle size={84} aria-hidden="true" />}
                  <strong>{isCorrect ? t('practice.correct') : t('practice.wrong')}</strong>
                  {!isCorrect && <HandShape letter={target} className="pr-result-hand" />}
                  {!isCorrect && lastSeen && <p>{t('practice.wrongSaw', { l: lastSeen })}</p>}
                </div>
              }
            />
          </div>
          <p className="visually-hidden" aria-live="polite">
            {feedback === 'correct' ? t('practice.correct')
              : feedback === 'wrong' ? `${t('practice.wrong')}. ${t('practice.wrongSaw', { l: lastSeen })}`
              : t('practice.srTarget', { l: target })}
          </p>

          <div className="pr-piles" data-deal>
            <div className="pr-pile pr-pile-ok" ref={okPileRef}>
              <span className="pr-pile-mark"><CheckCircle2 size={24} aria-hidden="true" /></span>
              <div><strong>{stats.correct}</strong><span>{t('practice.okPile')}</span></div>
            </div>
            <div className="pr-pile pr-pile-bad" ref={badPileRef}>
              <span className="pr-pile-mark"><XCircle size={24} aria-hidden="true" /></span>
              <div><strong>{stats.attempts - stats.correct}</strong><span>{t('practice.badPile')}</span></div>
            </div>
          </div>

          <div className="pr-controls" data-deal>
            <button type="button" className="btn btn-sun" onClick={sequentialTarget}><SkipForward size={18} aria-hidden="true" /> {t('practice.next')}</button>
            <button type="button" className="btn" onClick={nextTarget}><Shuffle size={18} aria-hidden="true" /> {t('practice.shuffle')}</button>
            <button type="button" className="btn btn-ghost" onClick={resetPractice}><RotateCcw size={18} aria-hidden="true" /> {t('practice.reset')}</button>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowTip(s => !s)}
            aria-expanded={showTip}
          >
            <HelpCircle size={16} aria-hidden="true" /> {t(showTip ? 'practice.hideTip' : 'practice.showTip')}
          </button>
          {showTip && <p className="pr-save" role="note">{t(`voice.hints.${target}`)}</p>}
          <p className="pr-save" role="status">{saveStatus}</p>
        </div>

        <section className="pr-strip" data-deal aria-label={t('practice.stripTitle')}>
          <h2 className="pr-strip-title">{t('practice.stripTitle')}</h2>
          <div className="pr-tiles">
            {LETTERS.map(l => {
              const has = practiceLetters.includes(l);
              const s = byLetter[l];
              const weak = s && s.bad > s.ok;
              return (
                <button
                  key={l}
                  type="button"
                  className={`tile pr-tile ${edgeClass(l)} ${l === target ? 'is-current' : ''} ${weak ? 'is-weak' : ''}`}
                  disabled={!has}
                  title={!has ? t('practice.noSamples') : weak ? t('practice.weak') : undefined}
                  aria-describedby={!has ? 'pr-missing' : undefined}
                  aria-pressed={l === target}
                  onClick={() => changeTarget(l)}
                >
                  {l}
                </button>
              );
            })}
          </div>
          {missing.length > 0 && (
            <p className="pr-strip-note" id="pr-missing">{t('practice.missingSingle', { l: missing.join(', ') })}</p>
          )}
        </section>
      </div>
    </div>
  );
}
