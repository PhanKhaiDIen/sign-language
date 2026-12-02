import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Layers, RefreshCw, RotateCcw, Shuffle, SkipForward, Target, XCircle, Activity } from 'lucide-react';
import { useHandTracking } from '../hooks/useHandTracking';
import { fetchTrainingSamples, savePracticeResult } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { drawHands, extractFeatures, knnPredict, LETTERS } from '../utils/handFeatures';
import '../assets/styles/PracticePage.css';

const CONFIRM_FRAMES = 28;   // ~1 giây ở 30fps
const NEXT_DELAY_MS = 700;

function getRandomLetter(letters, currentLetter) {
  if (letters.length <= 1) return letters[0] || 'A';

  let next = currentLetter;
  while (next === currentLetter) {
    next = letters[Math.floor(Math.random() * letters.length)];
  }
  return next;
}

export default function PracticePage() {
  const { token } = useAuth();
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const datasetRef = useRef(null);
  const targetRef = useRef('A');
  const stableLabelRef = useRef(null);
  const stableCountRef = useRef(0);
  const lockedRef = useRef(false);        // đang hiện kết quả, tạm dừng nhận diện
  const blockedLabelRef = useRef(null);   // nhãn vừa chấm, phải đổi tư thế mới chấm lại
  const distanceRef = useRef(null);
  const timerRef = useRef(null);

  const [dataset, setDataset] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [target, setTarget] = useState('A');
  const [prediction, setPrediction] = useState(null);
  const [distance, setDistance] = useState(null);
  const [progress, setProgress] = useState(0);
  const [feedback, setFeedback] = useState('ready');
  const [saveStatus, setSaveStatus] = useState('');
  const [stats, setStats] = useState({ correct: 0, attempts: 0, streak: 0 });

  useEffect(() => {
    fetchTrainingSamples()
      .then(data => setDataset(data))
      .catch(err => setLoadError(err.message));
  }, []);

  // Chỉ luyện những chữ cái thực sự có mẫu trong dataset
  const practiceLetters = useMemo(() => {
    const labels = [...new Set((dataset || []).map(sample => sample.label))]
      .filter(label => LETTERS.includes(label));
    return labels.length > 0 ? labels.sort() : LETTERS;
  }, [dataset]);

  useEffect(() => {
    datasetRef.current = dataset;
  }, [dataset]);

  // Khi dataset tải xong, đảm bảo chữ mục tiêu nằm trong danh sách có mẫu
  useEffect(() => {
    if (!practiceLetters.includes(targetRef.current)) {
      const first = practiceLetters[0];
      targetRef.current = first;
      setTarget(first);
    }
  }, [practiceLetters]);

  // Dọn timer khi rời trang
  useEffect(() => () => clearTimeout(timerRef.current), []);

  const resetLockState = useCallback(() => {
    stableLabelRef.current = null;
    stableCountRef.current = 0;
    lockedRef.current = false;
    setProgress(0);
  }, []);

  const changeTarget = useCallback((letter) => {
    clearTimeout(timerRef.current);
    targetRef.current = letter;
    setTarget(letter);
    setFeedback('ready');
    resetLockState();
  }, [resetLockState]);

  // Chữ ngẫu nhiên (dùng khi làm đúng và nút "Đảo ngẫu nhiên")
  const nextTarget = useCallback(() => {
    changeTarget(getRandomLetter(practiceLetters, targetRef.current));
  }, [changeTarget, practiceLetters]);

  // Chữ kế tiếp theo thứ tự bảng chữ cái
  function sequentialTarget() {
    const i = practiceLetters.indexOf(targetRef.current);
    changeTarget(practiceLetters[(i + 1) % practiceLetters.length]);
  }

  function resetPractice() {
    setStats({ correct: 0, attempts: 0, streak: 0 });
    setSaveStatus('');
    changeTarget(targetRef.current);
  }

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
    setFeedback(isCorrect ? 'correct' : 'wrong');
    setSaveStatus('Đang lưu kết quả...');

    savePracticeResult({
      targetLabel,
      predictedLabel: label,
      isCorrect,
      distance: distanceRef.current,
    }, token)
      .then(() => setSaveStatus('Đã lưu vào tiến độ'))
      .catch(err => setSaveStatus(`Chưa lưu được: ${err.message}`));

    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      if (isCorrect) {
        nextTarget();
      } else {
        setFeedback('ready');
        resetLockState();
      }
    }, NEXT_DELAY_MS);
  }, [nextTarget, resetLockState, token]);

  const onResults = useCallback((results) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawHands(canvas, results, { left: '#a78bfa', right: '#38bdf8' });

    const ds = datasetRef.current;
    if (!ds || ds.length === 0 || lockedRef.current) return;

    const { label, distance: dist } = knnPredict(extractFeatures(results), ds);
    distanceRef.current = dist;
    setPrediction(label);
    setDistance(dist);

    // Nhãn điều khiển (space/delete/idle) không tính là một lượt luyện
    const scorable = label && LETTERS.includes(label);

    if (!scorable || label !== blockedLabelRef.current) {
      blockedLabelRef.current = null;
    }
    if (!scorable || label === blockedLabelRef.current) {
      stableLabelRef.current = null;
      stableCountRef.current = 0;
      setProgress(0);
      return;
    }

    if (label === stableLabelRef.current) {
      stableCountRef.current += 1;
    } else {
      stableLabelRef.current = label;
      stableCountRef.current = 1;
    }

    setProgress(Math.min(stableCountRef.current / CONFIRM_FRAMES, 1));

    if (stableCountRef.current >= CONFIRM_FRAMES) {
      commitAttempt(label);
    }
  }, [commitAttempt]);

  useHandTracking({ videoRef, onResults });

  const accuracy = stats.attempts > 0 ? Math.round((stats.correct / stats.attempts) * 100) : 0;

  if (loadError) {
    return (
      <main className="practice-page">
        <div className="practice-error glass-panel">
          <XCircle size={48} className="error-icon" />
          <h1>Lỗi Dữ Liệu</h1>
          <p>{loadError}</p>
        </div>
      </main>
    );
  }

  return (
    <main className="practice-page">
      <div className="page-header">
        <h1>Luyện Tập Ký Hiệu</h1>
        <p>Thực hiện cử chỉ tay tương ứng với chữ cái được yêu cầu.</p>
      </div>

      <section className="practice-layout">
        {/* LEFT COLUMN: CAMERA */}
        <div className={`practice-camera-container ${feedback}`}>
          <div className="camera-wrapper">
            <video ref={videoRef} style={{ display: 'none' }} autoPlay playsInline />
            <canvas ref={canvasRef} width={1280} height={720} className="practice-canvas" />

            {!dataset && (
              <div className="practice-loading">
                <RefreshCw size={32} className="practice-spin" />
                <span>Đang tải mô hình...</span>
              </div>
            )}

            <div className="practice-live-badge">
              <span className="live-dot" /> LIVE
            </div>
            
            {/* Tích hợp Progress Bar thẳng vào viền dưới camera để trông ngầu hơn */}
            <div className="camera-progress-track">
              <div className="camera-progress-fill" style={{ width: `${progress * 100}%` }} />
            </div>
          </div>
          
          <div className="camera-status-bar">
             {feedback === 'correct' && <><CheckCircle2 size={18} /> Chính xác! Chuẩn bị chữ tiếp theo...</>}
             {feedback === 'wrong' && <><XCircle size={18} /> Sai rồi. Đổi tư thế và thử lại.</>}
             {feedback === 'ready' && <><Activity size={18} /> Đang chờ cử chỉ của bạn...</>}
          </div>
        </div>

        {/* RIGHT COLUMN: PANEL */}
        <aside className="practice-sidebar">
          
          {/* Target & Prediction Card */}
          <div className="glass-panel target-prediction-card">
            <div className="card-section">
              <div className="section-label"><Target size={16}/> Mục tiêu</div>
              <div className="target-letter-display">{target}</div>
            </div>
            
            <div className="divider"></div>
            
            <div className="card-section">
              <div className="section-label"><Layers size={16}/> Cảm biến</div>
              <div className={`prediction-display ${prediction === target ? 'match' : ''}`}>
                {prediction || '?'}
              </div>
              <div className="distance-badge">
                Sai số: {distance != null ? distance.toFixed(3) : '--'}
              </div>
            </div>
          </div>

          {/* Stats Grid */}
          <div className="glass-panel stats-grid">
            <div className="stat-box">
              <span className="stat-label">Chính xác</span>
              <span className="stat-value correct">{stats.correct}</span>
            </div>
            <div className="stat-box">
              <span className="stat-label">Đã thử</span>
              <span className="stat-value">{stats.attempts}</span>
            </div>
            <div className="stat-box">
              <span className="stat-label">Tỉ lệ đúng</span>
              <span className="stat-value">{accuracy}%</span>
            </div>
            <div className="stat-box">
              <span className="stat-label">Chuỗi (Streak)</span>
              <span className="stat-value streak">{stats.streak} 🔥</span>
            </div>
          </div>

          {saveStatus && (
            <div className="practice-save-status">
              {saveStatus}
            </div>
          )}

          {/* Controls */}
          <div className="glass-panel controls-grid">
            <button className="btn btn-primary" onClick={sequentialTarget}>
              <SkipForward size={18} /> Chuyển chữ
            </button>
            <button className="btn btn-secondary" onClick={nextTarget}>
              <Shuffle size={18} /> Đảo ngẫu nhiên
            </button>
            <button className="btn btn-danger" onClick={resetPractice}>
              <RotateCcw size={18} /> Làm lại từ đầu
            </button>
          </div>

        </aside>
      </section>
    </main>
  );
}
