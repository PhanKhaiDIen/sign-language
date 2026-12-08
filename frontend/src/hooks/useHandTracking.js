import { useRef, useEffect, useState } from 'react';

// hands.js và file model (locateFile) phải cùng phiên bản, nếu lệch thì model không khớp
const HANDS_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240';
const MEDIAPIPE_SCRIPTS = [
    `${HANDS_CDN}/hands.js`,
    'https://cdn.jsdelivr.net/npm/@mediapipe/drawing_utils@0.3.1675466124/drawing_utils.js',
];

// Nạp MediaPipe (window.Hands, window.drawConnectors…) lần đầu vào trang có camera,
// để trang chủ và các trang khác không phải tải thư viện nặng này.
let mediapipeLoad = null;
function loadMediaPipe() {
    mediapipeLoad ??= Promise.all(MEDIAPIPE_SCRIPTS.map(src => new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src;
        s.crossOrigin = 'anonymous';
        s.onload = resolve;
        s.onerror = reject;
        document.head.append(s);
    }))).catch(err => { mediapipeLoad = null; throw err; });
    return mediapipeLoad;
}

// http trên điện thoại không có getUserMedia → 'insecure'; thiếu thư viện (CDN lỗi) → 'error'
function envStatus() {
    if (!navigator.mediaDevices?.getUserMedia) return 'insecure';
    if (!window.Hands) return 'error';
    return 'starting';
}

// Điện thoại/máy tính bảng: màn hình cảm ứng, không có chuột
function isTouchDevice() {
    return typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
}

// Bật webcam + MediaPipe Hands, gọi onResults(results) cho mỗi frame.
// MediaPipe được nạp động bằng loadMediaPipe() ở trên.
// Trả về trạng thái camera: 'starting' | 'live' | 'denied' | 'nocam' | 'insecure' | 'error'.
export function useHandTracking({ videoRef, onResults }) {
    const onResultsRef = useRef(onResults);
    const liveRef = useRef(false);
    const [status, setStatus] = useState(() => navigator.mediaDevices?.getUserMedia ? 'starting' : 'insecure');

    useEffect(() => {
        onResultsRef.current = onResults;
    }, [onResults]);

    useEffect(() => {
        const video = videoRef.current;
        if (!video || !navigator.mediaDevices?.getUserMedia) return;

        let closed = false;
        let raf = 0;
        let hands = null;

        loadMediaPipe().then(() => {
            if (closed) return;
            const env = envStatus();
            if (env !== 'starting') { setStatus(env); return; }
            start();
        }, () => { if (!closed) setStatus('error'); });

        function start() {
            const mobile = isTouchDevice();

            hands = new window.Hands({
                locateFile: f => `${HANDS_CDN}/${f}`
            });

            hands.setOptions({
                maxNumHands: 2,
                // Model nhẹ trên điện thoại để giữ tốc độ khung hình
                modelComplexity: mobile ? 0 : 1,
                minDetectionConfidence: 0.35,
                minTrackingConfidence: 0.40,
            });

            hands.onResults((results) => {
                if (closed) return;
                if (!liveRef.current) { liveRef.current = true; setStatus('live'); }
                onResultsRef.current(results);
            });

            // Mỗi frame gửi hình cho Hands, đợi xong mới lấy frame kế (không dồn hàng đợi)
            const loop = async () => {
                if (closed) return;
                if (video.readyState >= 2) {
                    try {
                        await hands.send({ image: video });
                    } catch {
                        // hands đã bị close giữa chừng khi unmount
                    }
                }
                raf = requestAnimationFrame(loop);
            };

            // Tự gọi getUserMedia thay cho camera_utils: thư viện đó bật alert() tiếng Anh khi bị từ chối quyền.
            // Điện thoại: độ phân giải thấp hơn cho nhẹ. Điện thoại cầm dọc sẽ trả về khung dọc;
            // extractFeatures/drawHands tự xử lý tỉ lệ nên không bị méo.
            navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'user', width: mobile ? 640 : 1280, height: mobile ? 480 : 720 },
            }).then(async stream => {
                if (closed) { stream.getTracks().forEach(t => t.stop()); return; }
                video.srcObject = stream;
                await video.play();
                loop();
            }).catch(e => {
                if (closed) return;
                const n = e?.name;
                setStatus(n === 'NotAllowedError' || n === 'SecurityError' ? 'denied'
                    : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'nocam'
                    : 'error');
            });
        }

        return () => {
            closed = true;
            cancelAnimationFrame(raf);
            // Tắt hẳn webcam (đèn camera) khi rời trang
            video.srcObject?.getTracks?.().forEach(t => t.stop());
            hands?.close();
        };
    }, [videoRef]);

    return status;
}
