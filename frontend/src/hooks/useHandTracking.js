import { useRef, useEffect, useState } from 'react';

// Cùng phiên bản với <script> hands.js trong index.html, nếu lệch thì model không khớp
const HANDS_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240';

// Thiếu thư viện (CDN lỗi) → 'error'; http trên điện thoại không có getUserMedia → 'insecure'
function envStatus() {
    if (!window.Hands || !window.Camera) return 'error';
    if (!navigator.mediaDevices?.getUserMedia) return 'insecure';
    return 'starting';
}

// Điện thoại/máy tính bảng: màn hình cảm ứng, không có chuột
function isTouchDevice() {
    return typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
}

// Bật webcam + MediaPipe Hands, gọi onResults(results) cho mỗi frame.
// MediaPipe được nạp qua <script> trong index.html (window.Hands, window.Camera).
// Trả về trạng thái camera: 'starting' | 'live' | 'denied' | 'nocam' | 'insecure' | 'error'.
export function useHandTracking({ videoRef, onResults }) {
    const onResultsRef = useRef(onResults);
    const liveRef = useRef(false);
    const [status, setStatus] = useState(envStatus);

    useEffect(() => {
        onResultsRef.current = onResults;
    }, [onResults]);

    useEffect(() => {
        const video = videoRef.current;
        // Không chạy camera_utils khi thiếu điều kiện (tránh cả alert tiếng Anh của nó)
        if (!video || envStatus() !== 'starting') return;

        let closed = false;
        const mobile = isTouchDevice();

        const hands = new window.Hands({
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

        const camera = new window.Camera(video, {
            onFrame: async () => {
                if (closed) return;
                try {
                    await hands.send({ image: video });
                } catch {
                    // hands đã bị close giữa chừng khi unmount
                }
            },
            // Điện thoại: độ phân giải thấp hơn cho nhẹ. Điện thoại cầm dọc sẽ trả về khung dọc;
            // extractFeatures/drawHands tự xử lý tỉ lệ nên không bị méo.
            width: mobile ? 640 : 1280,
            height: mobile ? 480 : 720,
        });

        camera.start().catch(e => {
            if (closed) return;
            const n = e?.name;
            setStatus(n === 'NotAllowedError' || n === 'SecurityError' ? 'denied'
                : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'nocam'
                : 'error');
        });

        return () => {
            closed = true;
            camera.stop();
            // Tắt hẳn webcam (đèn camera) khi rời trang
            video.srcObject?.getTracks?.().forEach(t => t.stop());
            hands.close();
        };
    }, [videoRef]);

    return status;
}
