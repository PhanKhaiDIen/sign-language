import { useCallback, useEffect, useRef, useState } from 'react';
import { CloudUpload, Download, FileUp, RefreshCcw, Trash2, Undo2, X } from 'lucide-react';
import { useHandTracking } from '../hooks/useHandTracking';
import { uploadTrainingSamples } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import {
  CONTROL_LABELS, FEATURE_LENGTH, LETTERS,
  drawHands, extractFeatures, hasHands, isValidSample,
} from '../utils/handFeatures';
import { edgeClass } from '../utils/letters';
import { useDeal, useTiltAll } from '../motion/motion';
import { CameraTray } from './Workbench';
import './SignCanvas.css';

const HOLD_FRAMES = 15;   // số frame CÓ TAY được lấy trung bình thành 1 mẫu
const ALL_LABELS = [...LETTERS, ...CONTROL_LABELS];
const STORAGE_KEY = 'signDataset';

function loadDataset() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(data) ? data.filter(isValidSample) : [];
  } catch {
    return [];
  }
}

function countByLabel(dataset) {
  const c = {};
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
        alert('localStorage is full. Download dataset.json or sync to the server before reloading.');
      }
    }
  }, [dataset]);

  // Refs dùng trong vòng lặp frame realtime (MediaPipe)
  const captureBuffer = useRef([]);
  const recordingRef = useRef(false);
  const recordingLabelRef = useRef(LETTERS[0]);
  const countdownTimerRef = useRef(null);
  useEffect(() => () => clearInterval(countdownTimerRef.current), []);

  const onResults = useCallback((results) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawHands(canvas, results, { left: '#E9B23A', right: '#5FC2B1' });

    // Chỉ lấy frame có tay; frame trống sẽ kéo trung bình về 0 và làm hỏng mẫu
    if (!recordingRef.current || !hasHands(results)) return;

    captureBuffer.current.push(extractFeatures(results));
    setBufferCount(captureBuffer.current.length);

    if (captureBuffer.current.length >= HOLD_FRAMES) {
      const frames = captureBuffer.current;
      const avg = new Array(FEATURE_LENGTH).fill(0);
      frames.forEach(f => f.forEach((v, i) => { avg[i] += v / frames.length; }));

      recordingRef.current = false;
      captureBuffer.current = [];
      setIsRecording(false);
      setBufferCount(0);
      setDataset(prev => [...prev, { label: recordingLabelRef.current, features: avg }]);
    }
  }, []);

  useHandTracking({ videoRef, onResults });

  const busy = isRecording || countdown > 0;

  function startCountdownThenRecord() {
    if (busy) return;
    recordingLabelRef.current = label;
    let c = 3;
    setCountdown(c);
    clearInterval(countdownTimerRef.current);
    countdownTimerRef.current = setInterval(() => {
      c -= 1;
      setCountdown(c);
      if (c <= 0) {
        clearInterval(countdownTimerRef.current);
        captureBuffer.current = [];
        setBufferCount(0);
        recordingRef.current = true;
        setIsRecording(true);
      }
    }, 700);
  }

  function cancelRecording() {
    clearInterval(countdownTimerRef.current);
    recordingRef.current = false;
    captureBuffer.current = [];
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
    const question = replace
      ? `Replace the whole server dataset with the ${dataset.length} samples on this device?`
      : `Add ${dataset.length} samples from this device to the server dataset? (duplicates if already synced)`;
    if (!confirm(question)) return;

    setSyncing(true);
    setSyncStatus('…');
    try {
      const result = await uploadTrainingSamples(dataset, token, { replace });
      setSyncStatus(result.message);
    } catch (err) {
      setSyncStatus(err.message);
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
          alert('Invalid JSON: expected an array of samples.');
          return;
        }
        const valid = importedData.filter(isValidSample);
        const skipped = importedData.length - valid.length;
        setDataset(prev => [...prev, ...valid]);
        alert(`Imported ${valid.length} samples` + (skipped ? `, skipped ${skipped} invalid.` : '.'));
      } catch (error) {
        alert('Could not read JSON: ' + error.message);
      } finally {
        input.value = '';
      }
    };
    reader.readAsText(file);
  }

  function clearDataset() {
    if (!confirm('Clear all samples on this device? The server is not affected.')) return;
    setDataset([]);
  }

  // confirm() phải nằm NGOÀI setDataset: StrictMode gọi hàm updater 2 lần → hỏi 2 lần
  function undoLastSample() {
    if (dataset.length === 0) return;
    const last = dataset[dataset.length - 1];
    if (!confirm(`Remove the last sample ("${last.label}")?`)) return;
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
          <CameraTray videoRef={videoRef} ref={canvasRef} loading={false}>
            {countdown > 0 && (
              <div className="cv-count" aria-live="assertive">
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
          <p className="cv-help" data-deal>{t('canvas.help')}</p>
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
              <button className="btn btn-sun" onClick={startCountdownThenRecord} disabled={busy}>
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
              <button className="btn btn-sm btn-ink" onClick={() => syncToServer(true)} disabled={busy || syncing || totalSamples === 0}><RefreshCcw size={16} aria-hidden="true" /> {t('canvas.replace')}</button>
              <button className="btn btn-sm cv-danger" onClick={clearDataset} disabled={busy || totalSamples === 0}><Trash2 size={16} aria-hidden="true" /> {t('canvas.clear')}</button>
            </div>
            {syncStatus && <p className="cv-sync" role="status">{syncStatus}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
