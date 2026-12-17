import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  Copy,
  Delete,
  Hand,
  Space,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useHandTrackingControl } from '../hooks/useHandTracking';
import { useAuth } from '../context/AuthContext';
import { useHandPreference } from '../context/HandPreferenceContext';
import { useVoice } from '../context/VoiceContext';
import { fetchTrainingSamples } from '../services/api';
import {
  DIST_THRESHOLD,
  drawHands,
  extractFeatures,
  KNN_K,
  knnPredict,
} from '../utils/handFeatures';
import { edgeClass } from '../utils/letters';
import { errText, useI18n } from '../i18n/I18nContext';
import { useDeal, useTilt, useTiltAll } from '../motion/motion';
import { CameraTray, FlipCard, LoadError, Readouts } from './Workbench';
import './SignPredictor.css';

const HOLD_MS = 1050;        // giữ yên tay ~1.05s theo đồng hồ thực (độc lập FPS)
const GRACE_MS = 180;        // dung sai ngắn cho nhiễu 1–2 khung hình
const COOLDOWN_MS = 900;
const FLASH_MS = 700;        // thẻ lật hiện "Đã gõ" trong bao lâu
const HAND_COLORS = { left: '#E9B23A', right: '#2DD4BF', lineWidth: 4, radius: 4 };

export default function SignPredictor() {
  const { t } = useI18n();
  const { available: canSpeak, read, stop } = useVoice();
  const { user } = useAuth();
  const { hand, isLeft, toggleHand } = useHandPreference();
  const scope = useRef(null);
  const tiltRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  useDeal(scope);
  useTilt(tiltRef, { max: 8, glare: false });
  useTiltAll(scope);

  const [dataset, setDataset] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [retryCount, setRetryCount] = useState(0);
  const [prediction, setPrediction] = useState(null);
  const [text, setText] = useState('');
  const [pendingLabel, setPendingLabel] = useState(null);
  const [pendingProgress, setPendingProgress] = useState(0);
  const [typed, setTyped] = useState(null);
  const [speaking, setSpeaking] = useState(false);
  const [copied, setCopied] = useState(false);

  useLayoutEffect(() => stop, [text, stop]);

  useEffect(() => {
    let active = true;
    fetchTrainingSamples()
      .then(data => { if (active) setDataset(data); })
      .catch(err => { if (active) setLoadError(err); });
    return () => { active = false; };
  }, [retryCount]);

  const datasetRef = useRef(null);
  useEffect(() => { datasetRef.current = dataset; }, [dataset]);

  const holdRef = useRef({
    label: null,
    startedAt: 0,
    lastSeenAt: 0,
    committed: false,
    cooldownUntil: 0,
  });
  const lastUiRef = useRef({ prediction: null, pendingLabel: null, pendingProgress: 0 });
  const flashTimerRef = useRef(null);
  const copyTimerRef = useRef(null);
  useEffect(() => () => {
    clearTimeout(flashTimerRef.current);
    clearTimeout(copyTimerRef.current);
  }, []);

  const publishUi = useCallback((nextPred, nextPending, nextProgress) => {
    const qProgress = Math.round(nextProgress * 25) / 25;
    const prev = lastUiRef.current;
    if (prev.prediction !== nextPred) {
      prev.prediction = nextPred;
      setPrediction(nextPred);
    }
    if (prev.pendingLabel !== nextPending) {
      prev.pendingLabel = nextPending;
      setPendingLabel(nextPending);
    }
    if (prev.pendingProgress !== qProgress) {
      prev.pendingProgress = qProgress;
      setPendingProgress(qProgress);
    }
  }, []);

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

  // Phím tắt toàn trang (pha bubble, bỏ qua tương tác trong Coach / nút / liên kết / ô nhập)
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target;
      if (target instanceof HTMLElement) {
        if (target.isContentEditable) return;
        if (target.closest('.coach, a, button, input, textarea, select, [role="log"]')) return;
      }

      if (e.key === 'Backspace') {
        e.preventDefault();
        setText(prev => prev.slice(0, -1));
      } else if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        setText(prev => prev + ' ');
      } else if (e.key === 'Escape') {
        // Huỷ ký tự đang chờ; phải đổi tư thế mới bắt đầu đếm lại
        holdRef.current.committed = true;
        holdRef.current.startedAt = 0;
        holdRef.current.lastSeenAt = 0;
        lastUiRef.current.pendingLabel = null;
        lastUiRef.current.pendingProgress = 0;
        setPendingLabel(null);
        setPendingProgress(0);
      }
    }
    window.addEventListener('keydown', handleKeyDown, false);
    return () => window.removeEventListener('keydown', handleKeyDown, false);
  }, []);

  const onResults = useCallback((results) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawHands(canvas, results, HAND_COLORS);

    const ds = datasetRef.current;
    if (!ds || ds.length === 0) return;

    const features = extractFeatures(results, { preferredHand: hand });
    const { label: lb } = knnPredict(features, ds, KNN_K, DIST_THRESHOLD, hand);
    const now = performance.now();
    const state = holdRef.current;

    if (!lb) {
      if (state.label && !state.committed && now - state.lastSeenAt <= GRACE_MS) {
        const pausedProgress = Math.min((state.lastSeenAt - state.startedAt) / HOLD_MS, 0.99);
        publishUi(null, state.label, pausedProgress);
        return;
      }
      state.label = null;
      state.startedAt = 0;
      state.lastSeenAt = 0;
      state.committed = false;
      publishUi(null, null, 0);
      return;
    }

    if (lb === state.label) {
      state.lastSeenAt = now;
    } else if (state.label && !state.committed && now - state.lastSeenAt <= GRACE_MS) {
      const pausedProgress = Math.min((state.lastSeenAt - state.startedAt) / HOLD_MS, 0.99);
      publishUi(lb, state.label, pausedProgress);
      return;
    } else {
      state.label = lb;
      state.startedAt = now;
      state.lastSeenAt = now;
      state.committed = false;
    }

    // Mỗi lần giữ tay chỉ gõ 1 lần; muốn gõ lặp (vd "LL") thì đổi tư thế hoặc bỏ tay ra rồi làm lại
    const inCooldown = now < state.cooldownUntil;
    if (inCooldown || state.committed) {
      publishUi(lb, null, 0);
      return;
    }

    const elapsed = now - state.startedAt;
    const rawProgress = Math.min(elapsed / HOLD_MS, 1);

    if (elapsed >= HOLD_MS) {
      commitLabel(lb);
      state.committed = true;
      state.cooldownUntil = now + COOLDOWN_MS;
      publishUi(lb, null, 0);
      return;
    }

    publishUi(lb, lb, rawProgress);
  }, [commitLabel, hand, publishUi]);

  const { status: camStatus, retry: retryCamera } = useHandTrackingControl({ videoRef, onResults });

  function toggleSpeak() {
    if (speaking) {
      stop();
      setSpeaking(false);
      return;
    }
    if (!text.trim()) return;
    read(text, {
      start: () => setSpeaking(true),
      finish: () => setSpeaking(false),
    });
  }

  async function copyText() {
    if (!text) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      setCopied(true);
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted context
    }
  }

  if (loadError) {
    return (
      <LoadError
        message={errText(t, loadError)}
        onRetry={() => { setLoadError(null); setRetryCount(n => n + 1); }}
      />
    );
  }

  const shown = prediction ?? '';
  const typedName = typed === 'space' ? t('predictor.srSpace') : typed === 'delete' ? t('predictor.srDelete') : typed;
  const progressPct = Math.round(pendingProgress * 100);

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

  return (
    <div className="page pd-page" ref={scope}>
      <div className="wb-head" data-deal>
        <div>
          <h1>{t('predictor.title')}</h1>
        </div>
      </div>

      <div className="wb">
        <CameraTray
          videoRef={videoRef}
          ref={canvasRef}
          loading={!dataset}
          status={camStatus}
          onRetry={retryCamera}
          topRight={handChip}
        >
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
                    aria-label={t('learn.hold')}
                    aria-valuenow={progressPct}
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
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setText(prev => prev + ' ')}
              >
                <Space size={16} aria-hidden="true" /> {t('predictor.spaceBtn')}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setText(prev => prev.slice(0, -1))}
                disabled={!text}
              >
                <Delete size={16} aria-hidden="true" /> {t('predictor.backspaceBtn')}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={copyText}
                disabled={!text}
              >
                {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                {' '}
                {t(copied ? 'predictor.copied' : 'predictor.copy')}
              </button>
              {canSpeak && (
                <button
                  type="button"
                  className={`btn btn-sm ${speaking ? 'btn-sun' : ''}`}
                  onClick={toggleSpeak}
                  disabled={!speaking && !text.trim()}
                  aria-pressed={speaking}
                >
                  {speaking ? <Square size={15} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
                  {' '}
                  {t(speaking ? 'predictor.stopSpeak' : 'predictor.speak')}
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setText('')}
                disabled={!text}
              >
                <Trash2 size={16} aria-hidden="true" /> {t('predictor.clear')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
