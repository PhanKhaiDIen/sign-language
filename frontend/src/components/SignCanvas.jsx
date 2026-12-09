import { useCallback, useEffect, useRef, useState } from 'react';
import { CloudUpload, Download, FileUp, RefreshCcw, Trash2, Undo2, X } from 'lucide-react';
import { useHandTracking } from '../hooks/useHandTracking';
import { fetchTrainingSamples, uploadTrainingSamples } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { errText, useI18n } from '../i18n/I18nContext';
import {
  CONTROL_LABELS, FEATURE_LENGTH, LETTERS,
  drawHands, collectRecordingFrame, isValidSample,
} from '../utils/handFeatures';
import { edgeClass } from '../utils/letters';
import { useDeal, useTiltAll } from '../motion/motion';
import { CameraTray } from './Workbench';
import './SignCanvas.css';

const HOLD_FRAMES = 15;   // số frame CÓ TAY được lấy trung bình thành 1 mẫu
const ALL_LABELS = [...LETTERS, ...CONTROL_LABELS];
const STORAGE_KEY = 'signDataset';
const NO_HAND_MS = 8000;  // ghi quá lâu mà chưa đủ khung có tay thì tự huỷ

function loadDataset() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(data) ? data.filter(isValidSample) : [];
  } catch {
    return [];
  }
}

function countByLabel(dataset) {
  const c = Object.create(null);
  dataset.forEach(s => { c[s.label] = (c[s.label] || 0) + 1; });
  return c;
}

export default function SignCanvas() {
  const { t } = useI18n();
  const scope = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);
  useDeal(scope);
  useTiltAll(scope);

  const [label, setLabel] = useState(LETTERS[0]);
  const [isRecording, setIsRecording] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [bufferCount, setBufferCount] = useState(0);
  const [dataset, setDataset] = useState(loadDataset);
  // Chuỗi từ server, hoặc [key, vars] để dịch lúc render
  const [syncStatus, setSyncStatus] = useState('');
  const [syncing, setSyncing] = useState(false);
  const { token } = useAuth();
  const counts = countByLabel(dataset);
  const totalSamples = dataset.length;

  const storageWarnedRef = useRef(false);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(dataset));
      storageWarnedRef.current = false;
    } catch {
      if (!storageWarnedRef.current) {
        storageWarnedRef.current = true;
        alert(t('canvas.storageFull'));
      }
    }
  }, [dataset, t]);

  const datasetRef = useRef(dataset);
  useEffect(() => { datasetRef.current = dataset; }, [dataset]);

  // Refs dùng trong vòng lặp frame realtime (MediaPipe)
  const captureBuffer = useRef({ frames: [], slot: null, stream: null });
  const recordingRef = useRef(false);
  const recordingLabelRef = useRef(LETTERS[0]);
  const countdownTimerRef = useRef(null);
  const timeoutRef = useRef(null);
  useEffect(() => () => {
    clearInterval(countdownTimerRef.current);
    clearTimeout(timeoutRef.current);
  }, []);

  const onResults = useCallback((results) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawHands(canvas, results, { left: '#E9B23A', right: '#5FC2B1' });

    // Chỉ lấy frame có tay; frame trống sẽ kéo trung bình về 0 và làm hỏng mẫu
    if (!recordingRef.current) return;
    const frames = collectRecordingFrame(captureBuffer.current, results, videoRef.current?.srcObject);
    setBufferCount(frames.length);
    if (frames.length >= HOLD_FRAMES) {
      const avg = new Array(FEATURE_LENGTH).fill(0);
      frames.forEach(f => f.forEach((v, i) => { avg[i] += v / frames.length; }));

      const l = recordingLabelRef.current;
      const n = datasetRef.current.filter(s => s.label === l).length + 1;
      clearTimeout(timeoutRef.current);
      recordingRef.current = false;
      captureBuffer.current = { frames: [], slot: null, stream: null };
      setIsRecording(false);
      setBufferCount(0);
      setDataset(prev => [...prev, { label: l, features: avg }]);
      setSyncStatus(['canvas.saved', { l, n }]);
    }
  }, []);

  const camStatus = useHandTracking({ videoRef, onResults });

  const busy = isRecording || countdown > 0;
  const canRecord = camStatus === 'live' && !busy;

  function startCountdownThenRecord() {
    if (!canRecord) return;
    recordingLabelRef.current = label;
    let c = 3;
    setCountdown(c);
    clearInterval(countdownTimerRef.current);
    countdownTimerRef.current = setInterval(() => {
      c -= 1;
      setCountdown(c);
      if (c <= 0) {
        clearInterval(countdownTimerRef.current);
        captureBuffer.current = { frames: [], slot: null, stream: null };
        setBufferCount(0);
        recordingRef.current = true;
        setIsRecording(true);
        timeoutRef.current = setTimeout(() => {
          cancelRecording();
          setSyncStatus(['canvas.timeout']);
        }, NO_HAND_MS);
      }
    }, 700);
  }

  // Phím tắt ghi mẫu: R hoặc Enter (khi không đang chọn ô nhập/nút)
  useEffect(() => {
    function onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (!(e.key === 'r' || e.key === 'R' || e.key === 'Enter')) return;
      const tag = e.target instanceof HTMLElement ? e.target.tagName : '';
      if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(tag) || e.target?.isContentEditable) return;
      e.preventDefault();
      startCountdownThenRecord();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function cancelRecording() {
    clearInterval(countdownTimerRef.current);
    clearTimeout(timeoutRef.current);
    recordingRef.current = false;
    captureBuffer.current = { frames: [], slot: null, stream: null };
    setCountdown(0);
    setIsRecording(false);
    setBufferCount(0);
  }

  function downloadDataset() {
    const blob = new Blob([JSON.stringify(dataset, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sign_alphabet_dataset.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function syncToServer(replace) {
    if (dataset.length === 0) return;
    setSyncing(true);
    // Hỏi kèm số mẫu đang có trên server để thấy rõ "thêm lần nữa" sẽ nhân đôi
    const server = await fetchTrainingSamples().catch(() => null);
    const vars = { s: server?.length ?? '?', n: dataset.length };
    if (!confirm(t(replace ? 'canvas.replaceQ' : 'canvas.appendQ', vars))) { setSyncing(false); return; }

    setSyncStatus('…');
    try {
      const result = await uploadTrainingSamples(dataset, token, { replace });
      setSyncStatus(result.message);
    } catch (err) {
      setSyncStatus(errText(t, err));
    } finally {
      setSyncing(false);
    }
  }

  function handleFileImport(event) {
    const input = event.target;
    const file = input.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const importedData = JSON.parse(e.target.result);
        if (!Array.isArray(importedData)) {
          setSyncStatus(['canvas.importBad']);
          return;
        }
        const valid = importedData.filter(isValidSample);
        const skipped = importedData.length - valid.length;
        setDataset(prev => [...prev, ...valid]);
        setSyncStatus(['canvas.imported', { n: valid.length, k: skipped }]);
      } catch (error) {
        setSyncStatus(['canvas.importFail', { e: error.message }]);
      } finally {
        input.value = '';
      }
    };
    reader.readAsText(file);
  }

  function clearDataset() {
    if (!confirm(t('canvas.clearQ', { n: dataset.length }))) return;
    setDataset([]);
  }

  // confirm() phải nằm NGOÀI setDataset: StrictMode gọi hàm updater 2 lần → hỏi 2 lần
  function undoLastSample() {
    if (dataset.length === 0) return;
    const last = dataset[dataset.length - 1];
    const n = dataset.filter(s => s.label === last.label).length;
    if (!confirm(t('canvas.undoQ', { l: last.label, n }))) return;
    setDataset(prev => prev.slice(0, -1));
  }

  return (
    <div className="page" ref={scope}>
      <div className="wb-head" data-deal>
        <h1>{t('canvas.title')}</h1>
        <span className="cv-total">{t('canvas.total', { n: totalSamples })}</span>
      </div>

      <div className="wb">
        <div>
          <CameraTray videoRef={videoRef} ref={canvasRef} loading={false} status={camStatus}>
            {countdown > 0 && (
              <div className="cv-count">
                <span key={countdown} className="cv-count-card">{countdown}</span>
              </div>
            )}
            {isRecording && (
              <div className="cv-rec" role="status">
                <span className="wb-live-dot" aria-hidden="true" />
                {bufferCount === 0 ? t('canvas.noHand') : t('canvas.holding', { c: bufferCount, n: HOLD_FRAMES })}
                <span className="cv-rec-bar" style={{ '--p': bufferCount / HOLD_FRAMES }} />
              </div>
            )}
          </CameraTray>
          <p className="cv-help" data-deal>{t('canvas.help')} {t('canvas.shortcut')}</p>
        </div>

        <div className="wb-side">
          <div className="cv-panel paper" data-deal data-tilt>
            <span className="label">{t('canvas.pick')}</span>
            <div className="cv-labels" role="radiogroup" aria-label={t('canvas.pick')}>
              {ALL_LABELS.map(l => (
                <button
                  key={l}
                  role="radio"
                  aria-checked={label === l}
                  disabled={busy}
                  className={`tile cv-label ${edgeClass(l)} ${label === l ? 'is-on' : ''} ${l.length > 1 ? 'is-word' : ''}`}
                  onClick={() => setLabel(l)}
                >
                  <span>{l}</span>
                  <small>{counts[l] || 0}</small>
                </button>
              ))}
            </div>
            <div className="cv-rec-actions">
              <button className="btn btn-sun" onClick={startCountdownThenRecord} disabled={!canRecord}>
                {t('canvas.record', { l: label })}
              </button>
              {busy && (
                <button className="btn btn-ghost" onClick={cancelRecording}><X size={16} aria-hidden="true" /> {t('canvas.cancel')}</button>
              )}
            </div>
          </div>

          <div className="cv-panel paper" data-deal data-tilt>
            <span className="label">{t('canvas.datasetTitle')}</span>
            <input type="file" accept=".json" ref={fileInputRef} className="visually-hidden" tabIndex={-1} onChange={handleFileImport} />
            <div className="cv-actions">
              <button className="btn btn-sm btn-ghost" onClick={undoLastSample} disabled={busy || totalSamples === 0}><Undo2 size={16} aria-hidden="true" /> {t('canvas.undo')}</button>
              <button className="btn btn-sm btn-ghost" onClick={() => fileInputRef.current?.click()} disabled={busy}><FileUp size={16} aria-hidden="true" /> {t('canvas.import')}</button>
              <button className="btn btn-sm btn-ghost" onClick={downloadDataset} disabled={totalSamples === 0}><Download size={16} aria-hidden="true" /> {t('canvas.download')}</button>
              <button className="btn btn-sm btn-ink" onClick={() => syncToServer(false)} disabled={busy || syncing || totalSamples === 0}><CloudUpload size={16} aria-hidden="true" /> {t('canvas.append')}</button>
              <button className="btn btn-sm cv-danger" onClick={() => syncToServer(true)} disabled={busy || syncing || totalSamples === 0}><RefreshCcw size={16} aria-hidden="true" /> {t('canvas.replace')}</button>
              <button className="btn btn-sm cv-danger" onClick={clearDataset} disabled={busy || totalSamples === 0}><Trash2 size={16} aria-hidden="true" /> {t('canvas.clear')}</button>
            </div>
            <p className="cv-sync" role="status">{Array.isArray(syncStatus) ? t(...syncStatus) : syncStatus}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
