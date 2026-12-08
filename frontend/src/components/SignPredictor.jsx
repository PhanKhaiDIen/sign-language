import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Hand, Trash2, Volume2 } from 'lucide-react';
import { useHandTracking } from '../hooks/useHandTracking';
import { useAuth } from '../context/AuthContext';
import { fetchTrainingSamples } from '../services/api';
import { drawHands, extractFeatures, knnPredict } from '../utils/handFeatures';
import { edgeClass } from '../utils/letters';
import { errText, useI18n } from '../i18n/I18nContext';
import { useDeal, useTilt, useTiltAll } from '../motion/motion';
import { CameraTray, FlipCard, LoadError, Readouts } from './Workbench';
import './SignPredictor.css';

const CONFIRM_FRAMES = 36;   // ~1.2 giây ở 30fps
const COOLDOWN_MS = 900;
const FLASH_MS = 700;        // thẻ lật hiện "Đã gõ" trong bao lâu

export default function SignPredictor() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const scope = useRef(null);
  const tiltRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  useDeal(scope);
  useTilt(tiltRef, { max: 8, glare: false });
  useTiltAll(scope);

  const [dataset, setDataset] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [text, setText] = useState('');
  const [pendingLabel, setPendingLabel] = useState(null);
  const [pendingProgress, setPendingProgress] = useState(0);
  const [typed, setTyped] = useState(null);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    fetchTrainingSamples()
      .then(data => setDataset(data))
      .catch(err => setLoadError(err));
  }, []);

  const datasetRef = useRef(null);
  useEffect(() => { datasetRef.current = dataset; }, [dataset]);

  const stableLabelRef = useRef(null);
  const stableCountRef = useRef(0);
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
      const target = e.target;
      const isTypingTarget = target instanceof HTMLElement &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable);
      if (isTypingTarget) return;
      // Đang chọn một nút: Space/Enter vẫn để bấm nút, Backspace/Esc vẫn là phím tắt
      const onButton = target instanceof HTMLElement && target.tagName === 'BUTTON';
      if (onButton && (e.key === ' ' || e.code === 'Space' || e.key === 'Enter')) return;

      if (e.key === 'Backspace') {
        e.preventDefault();
        setText(prev => prev.slice(0, -1));
      } else if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        setText(prev => prev + ' ');
      } else if (e.key === 'Escape') {
        // Huỷ ký tự đang chờ; phải đổi tư thế mới bắt đầu đếm lại
        committedRef.current = true;
        setPendingLabel(null);
        setPendingProgress(0);
      }
    }
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, []);

  const resetPending = useCallback(() => {
    stableLabelRef.current = null;
    stableCountRef.current = 0;
    committedRef.current = false;
    setPendingLabel(null);
    setPendingProgress(0);
  }, []);

  const onResults = useCallback((results) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawHands(canvas, results, { left: '#E9B23A', right: '#5FC2B1', lineWidth: 4, radius: 4 });

    const ds = datasetRef.current;
    if (!ds || ds.length === 0) return;

    const { label: lb } = knnPredict(extractFeatures(results), ds);
    setPrediction(lb);

    if (!lb) {
      resetPending();
      return;
    }

    if (lb === stableLabelRef.current) {
      stableCountRef.current += 1;
    } else {
      stableLabelRef.current = lb;
      stableCountRef.current = 1;
      committedRef.current = false;
    }

    // Mỗi lần giữ tay chỉ gõ 1 lần; muốn gõ lặp (vd "LL") thì đổi tư thế hoặc bỏ tay ra rồi làm lại
    const inCooldown = Date.now() < cooldownUntilRef.current;
    if (inCooldown || committedRef.current) {
      setPendingLabel(null);
      setPendingProgress(0);
      return;
    }

    setPendingLabel(lb);
    setPendingProgress(Math.min(stableCountRef.current / CONFIRM_FRAMES, 1));

    if (stableCountRef.current >= CONFIRM_FRAMES) {
      commitLabel(lb);
      committedRef.current = true;
      cooldownUntilRef.current = Date.now() + COOLDOWN_MS;
      setPendingLabel(null);
      setPendingProgress(0);
    }
  }, [commitLabel, resetPending]);

  const camStatus = useHandTracking({ videoRef, onResults });
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

  function speakText() {
    if (!text.trim()) return;
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === 'vi' ? 'vi-VN' : 'en-US';
    utter.rate = 0.9;
    utter.onstart = () => setSpeaking(true);
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
  }

  if (loadError) return <LoadError message={errText(t, loadError)} />;

  const shown = prediction ?? '';
  const typedName = typed === 'space' ? t('predictor.srSpace') : typed === 'delete' ? t('predictor.srDelete') : typed;

  return (
    <div className="page pd-page" ref={scope}>
      <div className="wb-head" data-deal>
        <div>
          <p className="eyebrow">{t('home.edition')}</p>
          <h1>{t('predictor.title')}</h1>
        </div>
      </div>

      <div className="wb">
        <CameraTray videoRef={videoRef} ref={canvasRef} loading={!dataset} status={camStatus}>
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
                    {pendingLabel ? t('predictor.locking', { l: pendingLabel }) : prediction ? ' ' : t('predictor.noHand')}
                  </p>
                  <div className="lockbar" style={{ '--p': pendingProgress }}><i /></div>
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
              {canSpeak && (
                <button className="btn btn-sm" onClick={speakText} disabled={!text.trim()} aria-pressed={speaking}>
                  <Volume2 size={16} aria-hidden="true" /> {t(speaking ? 'predictor.speaking' : 'predictor.speak')}
                </button>
              )}
              <button className="btn btn-ghost btn-sm" onClick={() => setText('')} disabled={!text}>
                <Trash2 size={16} aria-hidden="true" /> {t('predictor.clear')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
