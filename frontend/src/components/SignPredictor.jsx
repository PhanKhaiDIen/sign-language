import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Delete, Hand, Space, Trash2, Volume2 } from 'lucide-react';
import { useHandTrackingControl } from '../hooks/useHandTracking';
import { useAuth } from '../context/AuthContext';
import { useHandPreference } from '../context/HandPreferenceContext';
import { useVoice } from '../context/VoiceContext';
import { fetchTrainingSamples } from '../services/api';
import { DIST_THRESHOLD, drawHands, extractFeatures, KNN_K, knnPredict } from '../utils/handFeatures';
import { createMotionTracker, drawMotionTrail } from '../utils/motionRecognizer';
import { edgeClass } from '../utils/letters';
import { errText, useI18n } from '../i18n/I18nContext';
import { useDeal, useTilt, useTiltAll } from '../motion/motion';
import { CameraTray, FlipCard, LoadError, Readouts } from './Workbench';
import './SignPredictor.css';

const HOLD_MS = 1000;        // giữ tay 1 giây (độc lập FPS)
const GRACE_MS = 180;        // chịu rớt khung hình ngắn khi giữ tay
const COOLDOWN_MS = 900;
const FLASH_MS = 700;        // thẻ lật hiện "Đã gõ" trong bao lâu
const HAND_COLORS = { left: '#E9B23A', right: '#5FC2B1', lineWidth: 4, radius: 4 };

export default function SignPredictor() {
  const { t } = useI18n();
  const { available: canSpeak, read, stop } = useVoice();
  const { user } = useAuth();
  const { hand } = useHandPreference();
  const scope = useRef(null);
  const tiltRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  useDeal(scope);
  useTilt(tiltRef, { max: 8, glare: false });
  useTiltAll(scope);

  const [dataset, setDataset] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [retryFetch, setRetryFetch] = useState(0);
  const [prediction, setPrediction] = useState(null);
  const [text, setText] = useState('');
  const [pendingLabel, setPendingLabel] = useState(null);
  const [pendingProgress, setPendingProgress] = useState(0);
  const [typed, setTyped] = useState(null);
  const [speaking, setSpeaking] = useState(false);
  useLayoutEffect(() => stop, [text, stop]);

  useEffect(() => {
    let active = true;
    fetchTrainingSamples()
      .then(data => { if (active) setDataset(data); })
      .catch(err => { if (active) setLoadError(err); });
    return () => { active = false; };
  }, [retryFetch]);

  const datasetRef = useRef(null);
  useEffect(() => { datasetRef.current = dataset; }, [dataset]);
  const handRef = useRef(hand);
  useEffect(() => { handRef.current = hand; }, [hand]);

  const holdRef = useRef({ label: null, startedAt: 0, lastSeenAt: 0 });
  const motionRef = useRef(null);
  const cooldownUntilRef = useRef(0);
  const committedRef = useRef(false);
  const flashTimerRef = useRef(null);
  useEffect(() => () => clearTimeout(flashTimerRef.current), []);

  const commitLabel = useCallback((lb) => {
    if (lb === 'space') {
      setText(prev => prev + ' ');
    } else if (lb === 'delete') {
      setText(prev => prev.slice(0, -1));
    } else if (lb !== 'idle') {
      setText(prev => prev + lb);
    }
    if (lb !== 'idle') {
      setTyped(lb);
      clearTimeout(flashTimerRef.current);
      flashTimerRef.current = setTimeout(() => setTyped(null), FLASH_MS);
    }
  }, []);

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.defaultPrevented) return;
      const target = e.target;
      const isTypingTarget = target instanceof HTMLElement &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable || target.closest('.coach'));
      if (isTypingTarget) return;
      const onButton = target instanceof HTMLElement && (target.tagName === 'BUTTON' || target.tagName === 'A');
      if (onButton && (e.key === ' ' || e.code === 'Space' || e.key === 'Enter')) return;

      if (e.key === 'Backspace') {
        e.preventDefault();
        setText(prev => prev.slice(0, -1));
      } else if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        setText(prev => prev + ' ');
      } else if (e.key === 'Escape') {
        committedRef.current = true;
        setPendingLabel(null);
        setPendingProgress(0);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const resetPending = useCallback(() => {
    holdRef.current = { label: null, startedAt: 0, lastSeenAt: 0 };
    committedRef.current = false;
    setPendingLabel(null);
    setPendingProgress(0);
  }, []);

  const onResults = useCallback((results) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawHands(canvas, results, HAND_COLORS);

    const ds = datasetRef.current;
    if (!ds || ds.length === 0) return;

    const now = performance.now();
    const preferredHand = handRef.current;
    if (!motionRef.current) motionRef.current = createMotionTracker();
    const motion = motionRef.current.update(results, { preferredHand, now });
    if (motion.trail.length >= 2) drawMotionTrail(canvas, motion.trail, '#2DD4BF');

    const inCooldown = now < cooldownUntilRef.current;
    if (motion.label && !inCooldown) {
      setPrediction(motion.label);
      commitLabel(motion.label);
      holdRef.current = { label: null, startedAt: 0, lastSeenAt: 0 };
      committedRef.current = true;
      cooldownUntilRef.current = now + COOLDOWN_MS;
      setPendingLabel(null);
      setPendingProgress(0);
      return;
    }

    const features = extractFeatures(results, { preferredHand });
    const { label: lb } = knnPredict(features, ds, KNN_K, DIST_THRESHOLD, preferredHand);
    const shownLabel = motion.activeLetter ?? lb;
    setPrediction(shownLabel);

    if (motion.activeLetter && motion.progress > 0.15 && !inCooldown) {
      holdRef.current = { label: null, startedAt: 0, lastSeenAt: 0 };
      setPendingLabel(motion.activeLetter);
      setPendingProgress(motion.progress);
      return;
    }

    const h = holdRef.current;
    if (!lb) {
      if (h.label && now - h.lastSeenAt <= GRACE_MS) return;
      resetPending();
      return;
    }

    if (lb === h.label) {
      h.lastSeenAt = now;
    } else {
      h.label = lb;
      h.startedAt = now;
      h.lastSeenAt = now;
      committedRef.current = false;
    }

    if (inCooldown || committedRef.current) {
      setPendingLabel(null);
      setPendingProgress(0);
      return;
    }

    const elapsed = now - h.startedAt;
    setPendingLabel(lb);
    setPendingProgress(Math.min(elapsed / HOLD_MS, 1));

    if (elapsed >= HOLD_MS) {
      commitLabel(lb);
      committedRef.current = true;
      cooldownUntilRef.current = now + COOLDOWN_MS;
      setPendingLabel(null);
      setPendingProgress(0);
    }
  }, [commitLabel, resetPending]);

  const { status: camStatus, retry: retryCam } = useHandTrackingControl({ videoRef, onResults });

  function speakText() {
    if (speaking) {
      stop();
      setSpeaking(false);
      return;
    }
    if (!text.trim()) return;
    read(text, { start: () => setSpeaking(true), finish: () => setSpeaking(false) });
  }

  if (loadError) {
    return <LoadError message={errText(t, loadError)} onRetry={() => { setLoadError(null); setRetryFetch(n => n + 1); }} />;
  }

  const shown = prediction ?? '';
  const typedName = typed === 'space' ? t('predictor.srSpace') : typed === 'delete' ? t('predictor.srDelete') : typed;

  return (
    <div className="page pd-page" ref={scope}>
      <div className="wb-head" data-deal>
        <div>
          <h1>{t('predictor.title')}</h1>
        </div>
      </div>

      <div className="wb">
        <CameraTray videoRef={videoRef} ref={canvasRef} loading={!dataset} status={camStatus} onRetry={retryCam}>
          <Readouts items={[
            { label: t('cam.sees'), value: prediction ?? t('cam.none') },
          ]} />
        </CameraTray>

        <div className="pd-hints" data-deal>
          <p className="pd-hints-title">{t('predictor.hintsTitle')}</p>
          <ul>
            <li>{t('predictor.hint1')}</li>
            <li><kbd>Backspace</kbd> <kbd>Space</kbd> {t('predictor.hint2')}</li>
            <li><kbd>Esc</kbd> {t('predictor.hint3')}</li>
          </ul>
          {!user && (
            <p className="pd-guest">{t('predictor.guestNote')} <Link to="/register">{t('predictor.guestCta')}</Link></p>
          )}
        </div>

        <div className="wb-side">
          <div ref={tiltRef} data-deal>
            <FlipCard
              flipped={!!typed}
              backClass="pd-back"
              front={
                <div className={`pd-card paper ${prediction ? `edge ${edgeClass(prediction)}` : ''}`}>
                  <span className="label">{t('predictor.result')}</span>
                  <div className={`pd-letter ${prediction ? '' : 'is-empty'} ${shown.length > 1 ? 'is-word' : ''}`}>
                    {prediction ? shown : <Hand size={96} strokeWidth={1.5} aria-hidden="true" />}
                  </div>
                  <p className="pd-pending">
                    {pendingLabel ? t('predictor.locking', { l: pendingLabel }) : prediction ? '\u00A0' : t('predictor.noHand')}
                  </p>
                  <div
                    className="lockbar"
                    role="progressbar"
                    aria-valuenow={Math.round(pendingProgress * 100)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    style={{ '--p': pendingProgress }}
                  >
                    <i />
                  </div>
                </div>
              }
              back={
                <div className="pd-typed">
                  <CheckCircle2 size={64} aria-hidden="true" />
                  <strong>{typed ? t('predictor.typed', { l: typedName }) : ''}</strong>
                </div>
              }
            />
          </div>
          <p className="visually-hidden" aria-live="polite">{typed ? t('predictor.typed', { l: typedName }) : ''}</p>

          <div className="pd-text paper" data-deal data-tilt>
            <span className="label">{t('predictor.textTitle')}</span>
            <p className="pd-output">
              {text ? <>{text}<span className="pd-caret" aria-hidden="true" /></> : <span className="pd-ph">{t('predictor.placeholder')}</span>}
            </p>
            <div className="pd-actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setText(prev => prev + ' ')}>
                <Space size={16} aria-hidden="true" /> {t('predictor.spaceBtn')}
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setText(prev => prev.slice(0, -1))} disabled={!text}>
                <Delete size={16} aria-hidden="true" /> {t('predictor.backspaceBtn')}
              </button>
              {canSpeak && (
                <button type="button" className="btn btn-sm" onClick={speakText} disabled={!text.trim() && !speaking} aria-pressed={speaking}>
                  <Volume2 size={16} aria-hidden="true" /> {t(speaking ? 'predictor.stopSpeak' : 'predictor.speak')}
                </button>
              )}
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setText('')} disabled={!text}>
                <Trash2 size={16} aria-hidden="true" /> {t('predictor.clear')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
