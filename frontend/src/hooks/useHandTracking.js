import { useRef, useEffect } from 'react';

// Bật webcam + MediaPipe Hands, gọi onResults(results) cho mỗi frame.
// MediaPipe được nạp qua <script> trong index.html (window.Hands, window.Camera).
export function useHandTracking({ videoRef, onResults }) {
    const onResultsRef = useRef(onResults);

    useEffect(() => {
        onResultsRef.current = onResults;
    }, [onResults]);

    useEffect(() => {
        const video = videoRef.current;
        if (!video || !window.Hands || !window.Camera) return;

        let closed = false;

        const hands = new window.Hands({
            locateFile: f => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${f}`
        });

        hands.setOptions({
            maxNumHands: 2,
            modelComplexity: 1,
            minDetectionConfidence: 0.35,
            minTrackingConfidence: 0.40,
        });

        hands.onResults((results) => {
            if (!closed) onResultsRef.current(results);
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
            width: 1280,
            height: 720,
        });

        camera.start();

        return () => {
            closed = true;
            camera.stop();
            // Tắt hẳn webcam (đèn camera) khi rời trang
            video.srcObject?.getTracks?.().forEach(t => t.stop());
            hands.close();
        };
    }, [videoRef]);
}
