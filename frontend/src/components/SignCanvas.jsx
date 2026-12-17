import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CloudUpload,
  Download,
  FileUp,
  Hand,
  RefreshCcw,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { useHandTrackingControl } from '../hooks/useHandTracking';
import { fetchTrainingSamples, uploadTrainingSamples } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useHandPreference } from '../context/HandPreferenceContext';
import { errText, useI18n } from '../i18n/I18nContext';
import {
  CONTROL_LABELS,
  FEATURE_LENGTH,
  LETTERS,
  drawHands,
  extractFeatures,
  isValidSample,
  recordingSlot,
} from '../utils/handFeatures';
import { edgeClass } from '../utils/letters';
import { useDeal, useTiltAll } from '../motion/motion';
import { CameraTray } from './Workbench';
import './SignCanvas.css';

const HOLD_FRAMES = 15;   // số frame CÓ TAY được lấy trung bình thành 1 mẫu
const ALL_LABELS = [...LETTERS, ...CONTROL_LABELS];
const STORAGE_KEY = 'signDataset';
const NO_HAND_MS = 8000;  // ghi quá lâu mà chưa đủ khung có tay thì tự huỷ
const HAND_COLORS = { left: '#E9B23A', right: '#2DD4BF', lineWidth: 4, radius: 4 };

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

// Tìm nút kế trên/dưới theo toạ độ hình học thực tế để hỗ trợ lưới đáp ứng & ô chiếm 2 cột
function findVerticalNeighbor(buttons, currentIdx, direction) {
  const current = buttons[currentIdx];
  if (!current) return currentIdx;
  const curRect = current.getBoundingClientRect();
  const curCx = curRect.left + curRect.width / 2;
  const curCy = curRect.top + curRect.height / 2;
  const rowTol = Math.max(8, curRect.height * 0.4);

  const rows = [];
  buttons.forEach((btn, idx) => {
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const cy = rect.top + rect.height / 2;
    const deltaY = cy - curCy;
    if (direction > 0 ? deltaY > rowTol : deltaY < -rowTol) {
      rows.push({ idx, absY: Math.abs(deltaY), dx: Math.abs((rect.left + rect.width / 2) - curCx) });
    }
  });

  if (!rows.length) {
    return direction > 0 ? 0 : buttons.length - 1;
  }
  const minY = Math.min(...rows.map(r => r.absY));
  const nextRow = rows.filter(r => r.absY <= minY + rowTol);
  nextRow.sort((a, b) => a.dx - b.dx);
  return nextRow[0].idx;
}

export default function SignCanvas() {
  const { t } = useI18n();
  const { token } = useAuth();
  const { hand, isLeft, toggleHand } = useHandPreference();
  const scope = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);
  const radioRefs = useRef([]);
  useDeal(scope);
  useTiltAll(scope);

  const [label, setLabel] = useState(LETTERS[0]);
  const [isRecording, setIsRecording] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [bufferCount, setBufferCount] = useState(0);
  const [dataset, setDataset] = useState(loadDataset);
  const [storageFull, setStorageFull] = useState(false);
  // Trạng thái phản hồi chuẩn i18n: null | { tone: 'ok' | 'info' | 'error', key?: string, vars?: object, text?: string }
  const [statusNote, setStatusNote] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [preparingConfirm, setPreparingConfirm] = useState(false);
  // Xác nhận nội tuyến thay cho confirm() chặn luồng
  const [pendingConfirm, setPendingConfirm] = useState(null);

  const counts = countByLabel(dataset);
  const totalSamples = dataset.length;

  const datasetRef = useRef(dataset);
  const saveLocal = useCallback((next) => {
    datasetRef.current = next;
    setDataset(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setStorageFull(false);
    } catch {
      setStorageFull(true);
    }
  }, []);

  // Refs dùng trong vòng lặp frame realtime (MediaPipe)
  const captureBuffer = useRef({ frames: [], slot: null, stream: null, hand: null });
  const lastBufferCountRef = useRef(0);
  const recordingRef = useRef(false);
  const recordingLabelRef = useRef(LETTERS[0]);
  const countdownTimerRef = useRef(null);
  const timeoutRef = useRef(null);

  useEffect(() => () => {
    clearInterval(countdownTimerRef.current);
    clearTimeout(timeoutRef.current);
  }, []);

  const cancelRecording = useCallback(() => {
    clearInterval(countdownTimerRef.current);
    clearTimeout(timeoutRef.current);
    recordingRef.current = false;
    captureBuffer.current = { frames: [], slot: null, stream: null, hand: null };
    lastBufferCountRef.current = 0;
    setCountdown(0);
    setIsRecording(false);
    setBufferCount(0);
  }, []);

  const onResults = useCallback((results) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawHands(canvas, results, HAND_COLORS);

    // Chỉ lấy frame có tay ổn định theo tay thuận; frame trống sẽ kéo trung bình về 0 và làm hỏng mẫu
    if (!recordingRef.current) return;
    const stream = videoRef.current?.srcObject;
    const slot = recordingSlot(results);
    const buf = captureBuffer.current;
    if (buf.slot !== slot || buf.stream !== stream || buf.hand !== hand) {
      buf.frames.length = 0;
      buf.slot = slot;
      buf.stream = stream;
      buf.hand = hand;
    }
    if (slot && stream) {
      const features = extractFeatures(results, { preferredHand: hand, allHands: false });
      if (features.some(v => v !== 0)) {
        buf.frames.push(features);
      }
    }

    const len = buf.frames.length;
    if (len !== lastBufferCountRef.current) {
      lastBufferCountRef.current = len;
      setBufferCount(len);
    }

    if (len >= HOLD_FRAMES) {
      const avg = new Array(FEATURE_LENGTH).fill(0);
      buf.frames.forEach(f => f.forEach((v, i) => { avg[i] += v / len; }));

      const l = recordingLabelRef.current;
      const next = [...datasetRef.current, { label: l, features: avg }];
      const n = next.filter(s => s.label === l).length;
      clearTimeout(timeoutRef.current);
      recordingRef.current = false;
      captureBuffer.current = { frames: [], slot: null, stream: null, hand: null };
      lastBufferCountRef.current = 0;
      setIsRecording(false);
      setBufferCount(0);
      saveLocal(next);
      setStatusNote({ tone: 'ok', key: 'canvas.saved', vars: { l, n } });
    }
  }, [hand, saveLocal]);

  const { status: camStatus, retry: retryCamera } = useHandTrackingControl({ videoRef, onResults });

  const busy = isRecording || countdown > 0;
  const canRecord = camStatus === 'live' && !busy && !syncing;

  function startCountdownThenRecord() {
    if (!canRecord) return;
    setPendingConfirm(null);
    recordingLabelRef.current = label;
    let c = 3;
    setCountdown(c);
    clearInterval(countdownTimerRef.current);
    countdownTimerRef.current = setInterval(() => {
      c -= 1;
      setCountdown(c);
      if (c <= 0) {
        clearInterval(countdownTimerRef.current);
        captureBuffer.current = { frames: [], slot: null, stream: null, hand: null };
        lastBufferCountRef.current = 0;
        setBufferCount(0);
        recordingRef.current = true;
        setIsRecording(true);
        timeoutRef.current = setTimeout(() => {
          cancelRecording();
          setStatusNote({ tone: 'error', key: 'canvas.timeout' });
        }, NO_HAND_MS);
      }
    }, 700);
  }

  // Phím tắt ghi mẫu: gắn một lần duy nhất (không tháo/lắp lại 30fps)
  const onGlobalKey = useEffectEvent((e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.key === 'Escape') {
      if (busy) {
        e.preventDefault();
        cancelRecording();
      } else if (pendingConfirm) {
        e.preventDefault();
        setPendingConfirm(null);
      }
      return;
    }
    if (!(e.key === 'r' || e.key === 'R' || e.key === 'Enter')) return;
    const target = e.target;
    if (target instanceof HTMLElement) {
      if (target.isContentEditable) return;
      if (target.closest('.coach, a, button, input, textarea, select, [role="log"]')) return;
    }
    e.preventDefault();
    startCountdownThenRecord();
  });

  useEffect(() => {
    const handler = (e) => onGlobalKey(e);
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  function handleRadioKeyDown(e, idx) {
    if (busy) return;
    let nextIdx = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % ALL_LABELS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + ALL_LABELS.length) % ALL_LABELS.length;
    else if (e.key === 'ArrowDown') nextIdx = findVerticalNeighbor(radioRefs.current, idx, 1);
    else if (e.key === 'ArrowUp') nextIdx = findVerticalNeighbor(radioRefs.current, idx, -1);
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = ALL_LABELS.length - 1;
    if (nextIdx === null) return;
    e.preventDefault();
    setLabel(ALL_LABELS[nextIdx]);
    radioRefs.current[nextIdx]?.focus();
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

  async function requestServerSync(replace) {
    if (dataset.length === 0 || syncing || preparingConfirm) return;
    setPreparingConfirm(true);
    setPendingConfirm(null);
    const server = await fetchTrainingSamples().catch(() => null);
    setPreparingConfirm(false);
    setPendingConfirm({
      type: replace ? 'replace' : 'append',
      key: replace ? 'canvas.replaceQ' : 'canvas.appendQ',
      vars: { s: server?.length ?? '?', n: dataset.length },
      danger: replace,
    });
  }

  function requestUndo() {
    if (dataset.length === 0) return;
    const last = dataset[dataset.length - 1];
    const n = dataset.filter(s => s.label === last.label).length;
    setPendingConfirm({
      type: 'undo',
      key: 'canvas.undoQ',
      vars: { l: last.label, n },
      danger: false,
    });
  }

  function requestClear() {
    if (dataset.length === 0) return;
    setPendingConfirm({
      type: 'clear',
      key: 'canvas.clearQ',
      vars: { n: dataset.length },
      danger: true,
    });
  }

  async function executePendingConfirm() {
    const action = pendingConfirm;
    if (!action) return;
    setPendingConfirm(null);

    if (action.type === 'undo') {
      if (datasetRef.current.length === 0) return;
      saveLocal(datasetRef.current.slice(0, -1));
      setStatusNote(null);
      return;
    }

    if (action.type === 'clear') {
      saveLocal([]);
      setStatusNote({ tone: 'info', key: 'canvas.clearedMock' });
      return;
    }

    const replace = action.type === 'replace';
    const snapshot = datasetRef.current;
    if (snapshot.length === 0) return;
    setSyncing(true);
    setStatusNote({ tone: 'info', key: 'common.loading' });
    try {
      await uploadTrainingSamples(snapshot, token, { replace });
      setStatusNote({
        tone: 'ok',
        key: replace ? 'canvas.replacedMock' : 'canvas.addedMock',
        vars: { n: snapshot.length },
      });
    } catch (err) {
      setStatusNote({ tone: 'error', text: errText(t, err) });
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
          setStatusNote({ tone: 'error', key: 'canvas.importBad' });
          return;
        }
        const valid = importedData.filter(isValidSample);
        const skipped = importedData.length - valid.length;
        saveLocal([...datasetRef.current, ...valid]);
        setStatusNote({ tone: 'ok', key: 'canvas.imported', vars: { n: valid.length, k: skipped } });
      } catch (error) {
        setStatusNote({ tone: 'error', key: 'canvas.importFail', vars: { e: error.message } });
      } finally {
        input.value = '';
      }
    };
    reader.readAsText(file);
  }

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

  const statusText = statusNote
    ? (statusNote.key ? t(statusNote.key, statusNote.vars) : statusNote.text)
    : '';

  return (
    <div className="page" ref={scope}>
      <div className="wb-head" data-deal>
        <h1>{t('canvas.title')}</h1>
        <span className="cv-total">{t('canvas.total', { n: totalSamples })}</span>
      </div>

      <div className="wb">
        <div>
          <CameraTray
            videoRef={videoRef}
            ref={canvasRef}
            loading={false}
            status={camStatus}
            onRetry={retryCamera}
            topRight={handChip}
          >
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
              {ALL_LABELS.map((l, idx) => {
                const selected = label === l;
                return (
                  <button
                    key={l}
                    ref={el => { radioRefs.current[idx] = el; }}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    tabIndex={selected ? 0 : -1}
                    disabled={busy}
                    className={`tile cv-label ${edgeClass(l)} ${selected ? 'is-on' : ''} ${l.length > 1 ? 'is-word' : ''}`}
                    onClick={() => setLabel(l)}
                    onKeyDown={(e) => handleRadioKeyDown(e, idx)}
                  >
                    <span>{l}</span>
                    <small>{counts[l] || 0}</small>
                  </button>
                );
              })}
            </div>
            <div className="cv-rec-actions">
              <button type="button" className="btn btn-sun" onClick={startCountdownThenRecord} disabled={!canRecord}>
                {t('canvas.record', { l: label })}
              </button>
              {busy && (
                <button type="button" className="btn btn-ghost" onClick={cancelRecording}>
                  <X size={16} aria-hidden="true" /> {t('canvas.cancel')}
                </button>
              )}
            </div>
          </div>

          <div className="cv-panel paper" data-deal data-tilt>
            <span className="label">{t('canvas.datasetTitle')}</span>
            <input type="file" accept=".json" ref={fileInputRef} className="visually-hidden" tabIndex={-1} onChange={handleFileImport} />
            <div className="cv-actions">
              <button type="button" className="btn btn-sm btn-ghost" onClick={requestUndo} disabled={busy || syncing || totalSamples === 0}>
                <Undo2 size={16} aria-hidden="true" /> {t('canvas.undo')}
              </button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => fileInputRef.current?.click()} disabled={busy || syncing}>
                <FileUp size={16} aria-hidden="true" /> {t('canvas.import')}
              </button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={downloadDataset} disabled={totalSamples === 0}>
                <Download size={16} aria-hidden="true" /> {t('canvas.download')}
              </button>
              <button type="button" className="btn btn-sm btn-ink" onClick={() => requestServerSync(false)} disabled={busy || syncing || preparingConfirm || totalSamples === 0}>
                <CloudUpload size={16} aria-hidden="true" /> {t('canvas.append')}
              </button>
              <button type="button" className="btn btn-sm cv-danger" onClick={() => requestServerSync(true)} disabled={busy || syncing || preparingConfirm || totalSamples === 0}>
                <RefreshCcw size={16} aria-hidden="true" /> {t('canvas.replace')}
              </button>
              <button type="button" className="btn btn-sm cv-danger" onClick={requestClear} disabled={busy || syncing || totalSamples === 0}>
                <Trash2 size={16} aria-hidden="true" /> {t('canvas.clear')}
              </button>
            </div>

            {pendingConfirm && (
              <div className={`cv-confirm ${pendingConfirm.danger ? 'is-danger' : ''}`} role="region" aria-live="polite">
                <p className="cv-confirm-text">
                  <AlertTriangle size={17} aria-hidden="true" />
                  <span>{t(pendingConfirm.key, pendingConfirm.vars)}</span>
                </p>
                <div className="cv-confirm-actions">
                  <button
                    type="button"
                    className={`btn btn-sm ${pendingConfirm.danger ? 'cv-danger' : 'btn-sun'}`}
                    onClick={executePendingConfirm}
                  >
                    <Check size={15} aria-hidden="true" /> {t('canvas.confirmAction')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => setPendingConfirm(null)}
                  >
                    <X size={15} aria-hidden="true" /> {t('canvas.cancel')}
                  </button>
                </div>
              </div>
            )}

            {storageFull && (
              <p className="error-note cv-banner" role="alert">
                <AlertTriangle size={17} aria-hidden="true" />
                <span>{t('canvas.storageFull')}</span>
              </p>
            )}

            {statusText && (
              <p
                className={`cv-sync ${statusNote.tone === 'error' ? 'error-note' : statusNote.tone === 'ok' ? 'info-note' : ''}`}
                role={statusNote.tone === 'error' ? 'alert' : 'status'}
              >
                {statusNote.tone === 'error' && <AlertTriangle size={16} aria-hidden="true" />}
                <span>{statusText}</span>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
