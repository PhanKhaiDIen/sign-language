import { useCallback, useEffect, useRef, useState } from 'react';
import { useHandTracking } from '../hooks/useHandTracking';
import { uploadTrainingSamples } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
    CONTROL_LABELS, FEATURE_LENGTH, LETTERS,
    drawHands, extractFeatures, hasHands, isValidSample,
} from '../utils/handFeatures';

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
    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const fileInputRef = useRef(null);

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
                alert('localStorage đã đầy, mẫu mới sẽ mất khi tải lại trang. Hãy bấm "Tải dataset.json" hoặc đồng bộ lên server.');
            }
        }
    }, [dataset]);

    // Refs dùng trong vòng lặp frame realtime (MediaPipe)
    const captureBuffer = useRef([]);
    const recordingRef = useRef(false);
    const recordingLabelRef = useRef(LETTERS[0]);
    const countdownTimerRef = useRef(null);

    // Dọn timer đếm ngược khi rời trang
    useEffect(() => () => clearInterval(countdownTimerRef.current), []);

    const onResults = useCallback((results) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        drawHands(canvas, results, { left: '#fbbf24', right: '#38bdf8' });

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

    function startCountdownThenRecord() {
        if (isRecording || countdown > 0) return;
        recordingLabelRef.current = label;
        let c = 2;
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
        if (dataset.length === 0) {
            alert('Chưa có dữ liệu để đồng bộ.');
            return;
        }
        const question = replace
            ? `GHI ĐÈ: xoá toàn bộ dataset trên server và thay bằng ${dataset.length} mẫu ở máy này?`
            : `Thêm ${dataset.length} mẫu ở máy này vào dataset trên server? (sẽ bị trùng nếu trước đó bạn đã đồng bộ các mẫu này)`;
        if (!confirm(question)) return;

        setSyncing(true);
        setSyncStatus('Đang tải lên...');
        try {
            const result = await uploadTrainingSamples(dataset, token, { replace });
            setSyncStatus(`✅ ${result.message}`);
        } catch (err) {
            setSyncStatus(`❌ Lỗi: ${err.message}`);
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
                    alert('Lỗi: File JSON không đúng định dạng (cần là một mảng).');
                    return;
                }
                const valid = importedData.filter(isValidSample);
                const skipped = importedData.length - valid.length;
                setDataset(prev => [...prev, ...valid]);
                alert(`Đã import ${valid.length} mẫu` + (skipped ? `, bỏ qua ${skipped} mẫu sai định dạng.` : '!'));
            } catch (error) {
                alert('Lỗi khi đọc file JSON: ' + error.message);
            } finally {
                // Reset để import lại cùng 1 file được
                input.value = '';
            }
        };
        reader.readAsText(file);
    }

    function clearDataset() {
        if (!confirm('Xoá hết dữ liệu ở máy này? (dữ liệu trên server không bị ảnh hưởng)')) return;
        setDataset([]);
    }

    // confirm() phải nằm NGOÀI setDataset: StrictMode gọi hàm updater 2 lần → hỏi 2 lần
    function undoLastSample() {
        if (dataset.length === 0) return;
        const last = dataset[dataset.length - 1];
        if (!confirm(`Xoá mẫu cuối cùng (nhãn "${last.label}")?`)) return;
        setDataset(prev => prev.slice(0, -1));
    }

    const busy = isRecording || countdown > 0;

    return (
        <div style={{ position: 'relative', width: '90vw', maxWidth: 1280, aspectRatio: '16/9', margin: '0 auto', borderRadius: 12, overflow: 'hidden' }}>
            <video ref={videoRef} style={{ display: 'none' }} autoPlay playsInline />
            <canvas ref={canvasRef} width={1280} height={720} style={{ width: '100%', height: '100%' }} />

            {countdown > 0 && (
                <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 80, color: '#fff', textShadow: '0 0 20px #000' }}>
                    {countdown}
                </div>
            )}
            {isRecording && (
                <div style={{ position: 'absolute', top: 14, left: 14, color: '#ef4444', fontWeight: 800, fontSize: 18 }}>
                    ● GIỮ YÊN TAY... ({bufferCount}/{HOLD_FRAMES}){bufferCount === 0 && ' — chưa thấy tay trong khung'}
                </div>
            )}

            <div style={{ position: 'absolute', bottom: 14, left: 14, right: 14, background: 'rgba(0,0,0,0.7)', padding: 12, borderRadius: 10, color: '#fff', fontFamily: 'sans-serif' }}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
                    <select value={label} onChange={e => setLabel(e.target.value)} disabled={busy} style={{ padding: 6, borderRadius: 6 }}>
                        {ALL_LABELS.map(l => (
                            <option key={l} value={l}>{l} ({counts[l] || 0} mẫu)</option>
                        ))}
                    </select>
                    <button onClick={startCountdownThenRecord} disabled={busy}>🔴 Ghi mẫu "{label}"</button>
                    {busy && <button onClick={cancelRecording}>✖ Huỷ</button>}
                    <button onClick={undoLastSample} disabled={busy || totalSamples === 0}>↩️ Xoá mẫu cuối</button>
                    <span>Tổng: {totalSamples} mẫu</span>

                    <input
                        type="file"
                        accept=".json"
                        ref={fileInputRef}
                        style={{ display: 'none' }}
                        onChange={handleFileImport}
                    />
                    <button onClick={() => fileInputRef.current?.click()} disabled={busy}>📂 Import JSON</button>

                    <button onClick={downloadDataset} disabled={totalSamples === 0}>💾 Tải dataset.json</button>
                    <button onClick={() => syncToServer(false)} disabled={busy || syncing || totalSamples === 0}>☁️ Thêm lên server</button>
                    <button onClick={() => syncToServer(true)} disabled={busy || syncing || totalSamples === 0}>♻️ Ghi đè server</button>
                    {syncStatus && <span style={{ fontSize: 12 }}>{syncStatus}</span>}
                    <button onClick={clearDataset} disabled={busy || totalSamples === 0}>🗑 Xoá hết</button>
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>
                    Đưa tay vào khung, chọn ký hiệu, bấm Ghi mẫu → giữ yên tư thế trong lúc đếm "GIỮ YÊN TAY"
                </div>
            </div>
        </div>
    );
}