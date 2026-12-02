import { useCallback, useEffect, useRef, useState } from 'react';
import { useHandTracking } from '../hooks/useHandTracking';
import { Volume2, Trash2, Cpu, Layers, Keyboard, Sparkles, AlertTriangle, RefreshCw } from 'lucide-react';
import '../assets/styles/SignPredictor.css';
import { fetchTrainingSamples } from '../services/api';
import { drawHands, extractFeatures, knnPredict } from '../utils/handFeatures';

const CONFIRM_FRAMES = 36;   // ~1.2 giây ở 30fps
const COOLDOWN_MS = 900;

export default function SignPredictor() {
    const videoRef = useRef(null);
    const canvasRef = useRef(null);

    const [dataset, setDataset] = useState(null);
    const [loadError, setLoadError] = useState(null);
    const [prediction, setPrediction] = useState(null);
    const [distance, setDistance] = useState(null);
    const [text, setText] = useState('');
    const [pendingLabel, setPendingLabel] = useState(null);
    const [pendingProgress, setPendingProgress] = useState(0); 

    useEffect(() => {
        fetchTrainingSamples()
            .then(data => setDataset(data))
            .catch(err => setLoadError(err.message));
    }, []);

    const datasetRef = useRef(null);
    useEffect(() => { datasetRef.current = dataset; }, [dataset]);

    const stableLabelRef = useRef(null);
    const stableCountRef = useRef(0);
    const cooldownUntilRef = useRef(0);
    const committedRef = useRef(false);

    const commitLabel = useCallback((lb) => {
        if (lb === 'space') {
            setText(prev => prev + ' ');
        } else if (lb === 'delete') {
            setText(prev => prev.slice(0, -1));
        } else if (lb !== 'idle') {
            setText(prev => prev + lb);
        }
    }, []);

    useEffect(() => {
        function handleKeyDown(e) {
            const target = e.target;
            const isTypingTarget =
                target instanceof HTMLElement &&
                (target.tagName === 'INPUT' ||
                    target.tagName === 'TEXTAREA' ||
                    target.tagName === 'SELECT' ||
                    target.isContentEditable);

            if (isTypingTarget) return;

            if (e.key === 'Backspace') {
                e.preventDefault();
                setText(prev => prev.slice(0, -1));
            } else if (e.key === ' ' || e.code === 'Space' || e.key === 'Spacebar') {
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
        drawHands(canvas, results, { left: '#F5E6C8', right: '#60a5fa', lineWidth: 4, radius: 4 });

        const ds = datasetRef.current;
        if (!ds || ds.length === 0) return;

        const { label: lb, distance: dist } = knnPredict(extractFeatures(results), ds);
        setPrediction(lb);
        setDistance(dist);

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

    useHandTracking({ videoRef, onResults });

    function speakText() {
        if (!text.trim()) return;
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'vi-VN'; 
        utter.rate = 0.9;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utter);
    }

    function clearText() {
        setText('');
    }

    if (loadError) {
        return (
            <div className="predictor-page">
                <div className="error-container">
                    <AlertTriangle size={48} className="error-icon" />
                    <h2>Lỗi kết nối hệ thống</h2>
                    <p>Không thể tải bộ dữ liệu cấu hình ký hiệu: {loadError}</p>
                </div>
            </div>
        );
    }

    return (
        <div className="predictor-page">
            <div className="predictor-layout">

                {/* CỘT TRÁI: Khu vực Camera live stream dữ liệu */}
                <div className={`camera-panel ${prediction ? 'has-prediction' : ''}`}>
                    <video ref={videoRef} style={{ display: 'none' }} autoPlay playsInline />
                    <canvas ref={canvasRef} width={1280} height={720} className="predictor-canvas" />

                    {!dataset && (
                        <div className="loading-overlay">
                            <RefreshCw size={32} className="spin-icon" />
                            <span>ĐỒNG BỘ DỮ LIỆU KNN DATASET...</span>
                        </div>
                    )}

                    <div className="rec-dot-badge">
                        <span className="dot"></span>
                        <span className="text"> LIVE </span>
                    </div>
                </div>

                {/* CỘT PHẢI: Bảng điều khiển & phân tích chỉ số */}
                <div className="side-panel">

                    {/* Khung chữ cái đang nhận diện */}
                    <div className="panel-card prediction-card">
                        <div className="card-header">
                            <Cpu size={16} />
                            <span>KẾT QUẢ NHẬN DIỆN</span>
                        </div>
                        <div className={`prediction-letter ${prediction ? 'active-text' : ''}`}>
                            {prediction ?? '—'}
                        </div>
                        <div className="prediction-distance">
                            <Layers size={14} />
                            <span>Khoảng cách vector: {distance != null ? distance.toFixed(4) : 'N/A'}</span>
                        </div>

                        {pendingLabel && (
                            <div className="pending-box">
                                <div className="pending-text">
                                    <Sparkles size={12} className="sparkle" />
                                    Đang khóa ký tự <strong>"{pendingLabel}"</strong>
                                </div>
                                <div className="pending-bar-track">
                                    <div
                                        className="pending-bar-fill"
                                        style={{ width: `${pendingProgress * 100}%` }}
                                    />
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Khung biên dịch chuỗi văn bản kết quả */}
                    <div className="panel-card text-card">
                        <div className="card-header">
                            <Keyboard size={16} />
                            <span>VĂN BẢN ĐÃ DỊCH CHỮ</span>
                        </div>
                        <div className="text-output-area">
                            {text || <span className="text-placeholder">Hệ thống đang chờ ký hiệu từ tay bạn...</span>}
                        </div>
                        
                        <div className="text-actions">
                            <button onClick={speakText} className="btn-action btn-speak" disabled={!text.trim()}>
                                <Volume2 size={16} />
                                Đọc phát âm
                            </button>
                            <button onClick={clearText} className="btn-action btn-clear" disabled={!text}>
                                <Trash2 size={16} />
                                Xóa toàn bộ
                            </button>
                        </div>
                    </div>

                    {/* Card phím tắt hướng dẫn thông minh */}
                    <div className="panel-card hint-card">
                        <div className="hint-title">💡 HƯỚNG DẪN ĐIỀU KHIỂN NHANH</div>
                        <ul className="hint-list">
                            <li>Giữ yên tư thế bàn tay trong <b>khoảng 1 giây</b> để máy gõ chữ tự động.</li>
                            <li>Ấn nút <b>Backspace</b> trên bàn phím máy tính để xóa nhanh 1 chữ cái.</li>
                            <li>Ấn nút <b>Esc</b> để hủy bỏ tiến trình nạp chữ hiện tại lập tức.</li>
                        </ul>
                    </div>

                </div>
            </div>
        </div>
    );
}
