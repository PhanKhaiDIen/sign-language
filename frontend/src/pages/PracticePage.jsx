import { useCallback, useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Hand,
  Lightbulb,
  RotateCcw,
  Shuffle,
  SkipForward,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { useHandTrackingControl } from '../hooks/useHandTracking';
import { useIdleNudge } from '../hooks/useIdleNudge';
import { fetchTrainingSamples, savePracticeResult } from '../services/api';
import { useGamification } from '../context/GamificationContext';
import { useAuth } from '../context/AuthContext';
import { useHandPreference } from '../context/HandPreferenceContext';
import { useVoice } from '../context/VoiceContext';
import { errText, useI18n } from '../i18n/I18nContext';
import { useFingerCoach } from '../hooks/useFingerCoach';
import {
  DIST_THRESHOLD,
  drawHands,
  extractFeatures,
  KNN_K,
  knnPredict,
  LETTERS,
} from '../utils/handFeatures';
import { STATIC_LETTERS } from '../utils/gamification';
import { edgeClass, MOTION_LETTERS } from '../utils/letters';
import { gsap, reducedMotion, useDeal, useTilt } from '../motion/motion';
import { CameraTray, FlipCard, LoadError, Readouts, FingerHint } from '../components/Workbench';
import HandShape from '../components/HandShape';
import './PracticePage.css';

const HOLD_MS = 950;         // thời gian giữ yên theo đồng hồ thực (~0.95s, độc lập FPS)
const GRACE_MS = 180;        // khoảng dung sai ngắn cho rung nhiễu khung hình
const RESULT_MS = 900;       // thời gian thẻ lật hiện kết quả đúng
const WRONG_MS = 2200;       // kết quả sai đứng lâu hơn để kịp so tay với hình
const STAMP_MS = 320;        // khoảnh khắc đóng dấu trước khi thẻ lật
const HAND_COLORS = { left: '#E9B23A', right: '#2DD4BF', lineWidth: 4, radius: 4 };
const STATIC_SET = new Set(STATIC_LETTERS);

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
  const practiceLetters = LETTERS.filter(letter => labels.has(letter) && !MOTION_LETTERS.includes(letter));
  if (practiceLetters.length) {
    const target = practiceLetters.includes(initialLetter) ? initialLetter : practiceLetters[0];
    return <PracticeSession key={initialLetter} initialLetter={target} dataset={data} practiceLetters={practiceLetters} />;
  }
  if (loadError) {
    return (
      <LoadError
        message={errText(t, loadError)}
        onRetry={() => { setLoadError(null); setRetry(n => n + 1); }}
      />
    );
  }
  return (
    <div className="page">
      <h1>{t('practice.title')}</h1>
      <p role="status">{t(data ? 'learn.noSamples' : 'common.loading')}</p>
    </div>
  );
}

function PracticeSession({ initialLetter, dataset, practiceLetters }) {
  const { token } = useAuth();
  const { applyResult } = useGamification();
  const { hand, isLeft, toggleHand } = useHandPreference();
  const { available: voiceAvailable, enabled: voiceEnabled, read, stop, updateSettings } = useVoice();
  const { t } = useI18n();
  const tipId = useId();

  const scope = useRef(null);
  const cardRef = useRef(null);
  const tiltRef = useRef(null);
  const okPileRef = useRef(null);
  const badPileRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const targetRef = useRef(initialLetter);
  const holdRef = useRef({ label: null, startedAt: 0, lastSeenAt: 0 });
  const lastUiRef = useRef({ prediction: null, progress: 0 });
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

  // Dừng mọi tween của thẻ/chồng thẻ khi rời trang
  useEffect(() => {
    const els = [cardRef.current, okPileRef.current, badPileRef.current];
    return () => {
      tossRef.current?.kill();
      saveRevision.current += 1;
      gsap.killTweensOf(els);
    };
  }, []);

  useEffect(() => () => { clearTimeout(timerRef.current); clearTimeout(stampTimerRef.current); }, []);

  // Hướng dẫn bằng giọng nói khi người dùng bật tự động đọc
  const voiceLine = feedback === 'correct'
    ? t('voice.praise')
    : feedback === 'wrong'
      ? t('voice.hint', { l: target, hint: t(`voice.hints.${target}`) })
      : t('voice.prompt', { l: target });
  const speakLine = useEffectEvent(() => read(voiceLine));
  useEffect(() => {
    if (!voiceEnabled || !voiceLine) return;
    const timer = setTimeout(() => speakLine(), 0);
    return () => { clearTimeout(timer); stop(); };
  }, [voiceEnabled, voiceLine, target, feedback, stop]);

  const resetLockState = useCallback(() => {
    holdRef.current = { label: null, startedAt: 0, lastSeenAt: 0 };
    lockedRef.current = false;
    lastUiRef.current.progress = 0;
    setProgress(0);
  }, []);

  // Thẻ mới được chia ra từ sâu trục Z
  const dealIn = useCallback(() => {
    const card = cardRef.current;
    if (!card) return;
    gsap.killTweensOf(card);
    if (reducedMotion()) {
      gsap.set(card, { clearProps: 'transform,opacity' });
      return;
    }
    // Thẻ mới không được "lật ngược" khi mặt kết quả bị gỡ: tắt transition một nhịp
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

  // Thẻ bay vào chồng Đúng/Sai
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
    holdRef.current = { label: null, startedAt: 0, lastSeenAt: 0 };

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
      // Sai: giữ nguyên chữ cần làm, chỉ lật thẻ lại, không ném vào chồng / chia lại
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

    const features = extractFeatures(results, { preferredHand: hand });
    const { label, distance: dist } = knnPredict(features, dataset, KNN_K, DIST_THRESHOLD, hand);
    coachRun(canvas, results, features, { target: targetRef.current, label, dataset, preferredHand: hand });
    distanceRef.current = dist;

    if (lastUiRef.current.prediction !== label) {
      lastUiRef.current.prediction = label;
      setPrediction(label);
    }

    const now = performance.now();
    const hold = holdRef.current;

    // Nhãn điều khiển (space/delete/idle) và chữ chuyển động không tính là một lượt luyện
    const scorable = Boolean(label && LETTERS.includes(label) && STATIC_SET.has(label) && !MOTION_LETTERS.includes(label));
    if (!scorable || label !== blockedLabelRef.current) blockedLabelRef.current = null;

    let rawProgress;
    if (scorable && label !== blockedLabelRef.current) {
      if (label === hold.label) {
        hold.lastSeenAt = now;
        const elapsed = now - hold.startedAt;
        rawProgress = Math.min(elapsed / HOLD_MS, 1);
        if (elapsed >= HOLD_MS) {
          lastUiRef.current.progress = 1;
          setProgress(1);
          commitAttempt(label);
          return;
        }
      } else if (hold.label && now - hold.lastSeenAt <= GRACE_MS) {
        rawProgress = Math.min((hold.lastSeenAt - hold.startedAt) / HOLD_MS, 0.99);
      } else {
        hold.label = label;
        hold.startedAt = now;
        hold.lastSeenAt = now;
        rawProgress = 0;
      }
    } else if (hold.label && label !== blockedLabelRef.current && now - hold.lastSeenAt <= GRACE_MS) {
      rawProgress = Math.min((hold.lastSeenAt - hold.startedAt) / HOLD_MS, 0.99);
    } else {
      hold.label = null;
      hold.startedAt = 0;
      hold.lastSeenAt = 0;
      rawProgress = 0;
    }

    const qProgress = Math.round(rawProgress * 25) / 25;
    if (lastUiRef.current.progress !== qProgress) {
      lastUiRef.current.progress = qProgress;
      setProgress(qProgress);
    }
  }, [coachClear, coachRun, commitAttempt, dataset, hand, observeHand]);

  const { status: camStatus, retry: retryCamera } = useHandTrackingControl({ videoRef, onResults });

  const accuracy = stats.attempts > 0 ? Math.round((stats.correct / stats.attempts) * 100) : 0;
  const index = practiceLetters.indexOf(target) + 1;
  const isCorrect = feedback === 'correct';
  const missingMotion = LETTERS.filter(l => MOTION_LETTERS.includes(l) && !practiceLetters.includes(l));
  const missingStatic = LETTERS.filter(l => !MOTION_LETTERS.includes(l) && !practiceLetters.includes(l));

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
    <div className="page pr-page" ref={scope}>
      <div className="wb-head" data-deal>
        <div>
          <h1>{t('practice.title')}</h1>
        </div>
        <div className="pr-chips">
          <span className="pr-chip">{t('practice.accuracy')} <strong>{accuracy}%</strong></span>
          <span className="pr-chip">{t('practice.streak')} <strong>{stats.streak}</strong></span>
          {voiceAvailable && (
            <button
              type="button"
              className={`pr-voice-btn ${voiceEnabled ? 'is-on' : ''}`}
              aria-pressed={voiceEnabled}
              aria-label={t('practice.voiceToggle')}
              title={t('practice.voiceToggle')}
              onClick={() => updateSettings({ enabled: !voiceEnabled })}
            >
              {voiceEnabled ? <Volume2 size={16} aria-hidden="true" /> : <VolumeX size={16} aria-hidden="true" />}
              <span>{t('voice.title')}</span>
            </button>
          )}
        </div>
      </div>

      <div className="wb">
        <CameraTray
          videoRef={videoRef}
          ref={canvasRef}
          status={camStatus}
          onRetry={retryCamera}
          topRight={handChip}
          topBanner={topBanner}
        >
          <Readouts items={[
            { label: t('cam.sees'), value: prediction ?? t('cam.none') },
          ]} />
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
                    {/* Chữ là khuôn rỗng, mực dâng theo tiến độ khoá; lúc khoá thì đóng dấu */}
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
                  <p className="pr-hold">{t('practice.hold')}</p>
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

          <div className="pr-tip-panel paper">
            <button
              type="button"
              className="pr-tip-toggle"
              aria-expanded={showTip}
              aria-controls={tipId}
              aria-label={t('practice.tipToggle')}
              onClick={() => setShowTip(open => !open)}
            >
              <Lightbulb size={16} aria-hidden="true" />
              <span>{t(showTip ? 'practice.hideTip' : 'practice.showTip')}</span>
            </button>
            {showTip && (
              <p id={tipId} className="pr-tip-text">
                {t(`voice.hints.${target}`)}
              </p>
            )}
          </div>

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
            <button type="button" className="btn btn-sun" onClick={sequentialTarget}>
              <SkipForward size={18} aria-hidden="true" /> {t('practice.next')}
            </button>
            <button type="button" className="btn" onClick={nextTarget}>
              <Shuffle size={18} aria-hidden="true" /> {t('practice.shuffle')}
            </button>
            <button type="button" className="btn btn-ghost" onClick={resetPractice}>
              <RotateCcw size={18} aria-hidden="true" /> {t('practice.reset')}
            </button>
          </div>
          <p className="pr-save" role="status">{saveStatus}</p>
        </div>

        {/* Không gắn data-deal cho dải chữ để không bao giờ bị kẹt opacity: 0 trên di động */}
        <section className="pr-strip" aria-label={t('practice.stripTitle')}>
          <h2 className="pr-strip-title">{t('practice.stripTitle')}</h2>
          <div className="pr-tiles">
            {LETTERS.map(l => {
              const has = practiceLetters.includes(l);
              const isMotion = MOTION_LETTERS.includes(l);
              const s = byLetter[l];
              const weak = s && s.bad > s.ok;
              return (
                <button
                  key={l}
                  type="button"
                  className={`tile pr-tile ${edgeClass(l)} ${l === target ? 'is-current' : ''} ${weak ? 'is-weak' : ''}`}
                  disabled={!has}
                  title={!has ? (isMotion ? t('learn.motionBadge') : t('practice.noSamples')) : weak ? t('practice.weak') : undefined}
                  aria-describedby={!has ? (isMotion ? 'pr-missing-motion' : 'pr-missing-static') : undefined}
                  aria-pressed={l === target}
                  onClick={() => changeTarget(l)}
                >
                  {l}
                </button>
              );
            })}
          </div>
          {missingMotion.length > 0 && (
            <p className="pr-strip-note" id="pr-missing-motion">
              {t('practice.missingMotion', { l: missingMotion.join(', ') })}
            </p>
          )}
          {missingStatic.length > 0 && (
            <p className="pr-strip-note" id="pr-missing-static">
              {t('practice.missingSingle', { l: missingStatic.join(', ') })}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
