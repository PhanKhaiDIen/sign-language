import { useRef, useEffect, useState, useCallback } from 'react';

// hands.js và file model (locateFile) phải cùng phiên bản, nếu lệch thì model không khớp
const HANDS_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240';
const MEDIAPIPE_SCRIPTS = [
    `${HANDS_CDN}/hands.js`,
    'https://cdn.jsdelivr.net/npm/@mediapipe/drawing_utils@0.3.1675466124/drawing_utils.js',
];

function hasMediaPipeGlobals() {
    return Boolean(
        window.Hands &&
        window.drawConnectors &&
        window.drawLandmarks &&
        window.HAND_CONNECTIONS
    );
}

// Chống nạp trùng thẻ <script> theo src và dọn thẻ lỗi để retry() hoạt động sạch
function loadScript(src) {
    const existing = Array.from(document.querySelectorAll('script')).find(el => el.src === src);
    if (existing) {
        if (existing.dataset.loaded === 'true') return Promise.resolve();
        return new Promise((resolve, reject) => {
            existing.addEventListener('load', () => { existing.dataset.loaded = 'true'; resolve(); }, { once: true });
            existing.addEventListener('error', err => { existing.remove(); reject(err); }, { once: true });
        });
    }
    return new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src;
        s.crossOrigin = 'anonymous';
        s.onload = () => { s.dataset.loaded = 'true'; resolve(); };
        s.onerror = err => { s.remove(); reject(err); };
        document.head.append(s);
    });
}

// Nạp MediaPipe (window.Hands, window.drawConnectors…) lần đầu vào trang có camera,
// để trang chủ và các trang khác không phải tải thư viện nặng này.
let mediapipeLoad = null;
function loadMediaPipe() {
    if (hasMediaPipeGlobals()) return Promise.resolve();
    mediapipeLoad ??= Promise.all(MEDIAPIPE_SCRIPTS.map(loadScript))
        .catch(err => { mediapipeLoad = null; throw err; });
    return mediapipeLoad;
}

// http trên điện thoại không có getUserMedia → 'insecure'; thiếu thư viện (CDN lỗi) → 'error'
function envStatus() {
    if (!navigator.mediaDevices?.getUserMedia) return 'insecure';
    if (!hasMediaPipeGlobals()) return 'error';
    return 'starting';
}

// Điện thoại/máy tính bảng: màn hình cảm ứng, không có chuột
function isTouchDevice() {
    return typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
}

// Own all resources for one specific video. Optional loader supports hardware-free QA.
export function startTrackingSession(video, getVideo, onStatus, onResults, load = loadMediaPipe) {
    let closed = false, live = false, raf = 0, stream = null, hands = null, sending = false;
    let previousTime = null;
    const doc = video.ownerDocument ?? (typeof document !== 'undefined' ? document : null);
    const useVideoFrames = typeof video.requestVideoFrameCallback === 'function' && typeof video.cancelVideoFrameCallback === 'function';
    const schedule = () => { raf = useVideoFrames ? video.requestVideoFrameCallback(frame) : requestAnimationFrame(frame); };
    // Scope MutationObserver to video.parentElement when available (fallback to video.isConnected in frame loop).
    const observer = new MutationObserver(() => { active(); });

    const onTrackEnded = () => {
        if (active()) fail('error');
    };
    const onVisibilityChange = () => {
        if (!active() || doc?.visibilityState !== 'visible') return;
        const tracks = stream?.getTracks?.() ?? [];
        if (tracks.length && tracks.every(track => track.readyState === 'ended')) {
            fail('error');
            return;
        }
        if (stream && video.paused) {
            Promise.resolve(video.play?.()).catch(() => { fail('error'); });
        }
    };

    const closeHands = () => {
        const model = hands;
        hands = null;
        if (model) Promise.resolve().then(() => model.close()).catch(() => {});
    };
    function stop() {
        if (closed) return;
        closed = true;
        observer.disconnect();
        doc?.removeEventListener?.('visibilitychange', onVisibilityChange);
        if (useVideoFrames) video.cancelVideoFrameCallback(raf);
        else cancelAnimationFrame(raf);
        if (stream) {
            stream.getTracks().forEach(track => {
                track.removeEventListener?.('ended', onTrackEnded);
                track.stop();
            });
            if (video.srcObject === stream) video.srcObject = null;
            stream = null;
        }
        if (!sending) closeHands();
    }
    function active() {
        if (!closed && (!video.isConnected || getVideo() !== video)) stop();
        return !closed;
    }
    function fail(status) {
        if (!active()) return;
        stop();
        onStatus(status);
    }
    async function frame() {
        if (!active()) return;
        if (video.readyState >= 2 && (useVideoFrames || video.currentTime !== previousTime)) {
            previousTime = video.currentTime;
            sending = true;
            try { await hands.send({ image: video }); }
            catch { fail('error'); }
            finally { sending = false; if (closed) closeHands(); }
        }
        if (active()) schedule();
    }
    async function start() {
        await load();
        if (!active()) return;
        const env = envStatus();
        if (env !== 'starting') { fail(env); return; }
        const mobile = isTouchDevice();
        hands = new window.Hands({ locateFile: f => `${HANDS_CDN}/${f}` });
        hands.setOptions({ maxNumHands: 2, modelComplexity: mobile ? 0 : 1,
            minDetectionConfidence: 0.35, minTrackingConfidence: 0.40 });
        hands.onResults(results => {
            if (!active()) return;
            if (!live) { live = true; onStatus('live'); }
            // Cô lập lỗi vẽ UI khỏi luồng camera phần cứng
            try {
                onResults(results);
            } catch (e) {
                console.error('[handTracking] onResults', e);
            }
        });
        let acquired;
        try {
            acquired = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'user', width: mobile ? 640 : 1280, height: mobile ? 480 : 720 },
            });
        } catch (e) {
            let err = e;
            if (e?.name === 'OverconstrainedError') {
                try {
                    acquired = await navigator.mediaDevices.getUserMedia({ video: true });
                } catch (fallbackErr) {
                    err = fallbackErr;
                }
            }
            if (!acquired) {
                const name = err?.name;
                fail(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied'
                    : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'nocam'
                    : name === 'NotReadableError' || name === 'AbortError' ? 'busy' : 'error');
                if (name !== 'NotAllowedError') console.error('[camera]', name, err?.message);
                return;
            }
        }
        if (!active()) { acquired.getTracks().forEach(track => track.stop()); return; }
        stream = acquired;
        stream.getTracks().forEach(track => track.addEventListener?.('ended', onTrackEnded));
        doc?.addEventListener?.('visibilitychange', onVisibilityChange);
        video.srcObject = stream;
        await video.play();
        if (active()) schedule();
    }
    const observeTarget = video.parentElement || video.ownerDocument;
    if (observeTarget) {
        observer.observe(observeTarget, { childList: true, subtree: !video.parentElement });
    }
    onStatus('starting');
    start().catch(err => { console.error('[camera]', err?.name || err); fail('error'); });
    return { video, stop };
}

// Bật webcam + MediaPipe Hands, trả về { status, retry } để hồi phục camera không cần tải lại trang.
export function useHandTrackingControl({ videoRef, onResults }) {
    const onResultsRef = useRef(onResults);
    const sessionRef = useRef(null);
    const [status, setStatus] = useState(() => navigator.mediaDevices?.getUserMedia ? 'starting' : 'insecure');
    const [attempt, setAttempt] = useState(0);

    const reportStatus = useCallback(value => setStatus(value), []);
    const retry = useCallback(() => {
        sessionRef.current?.stop();
        sessionRef.current = null;
        setStatus(navigator.mediaDevices?.getUserMedia ? 'starting' : 'insecure');
        setAttempt(n => n + 1);
    }, []);

    useEffect(() => { onResultsRef.current = onResults; }, [onResults]);
    useEffect(() => () => {
        sessionRef.current?.stop();
        sessionRef.current = null;
    }, []);

    // A ref object is stable even when its video is conditionally removed/replaced.
    // Reconcile the actual element after each React commit; leave unchanged sessions alone.
    useEffect(() => {
        const video = videoRef.current;
        if (sessionRef.current?.video === video && sessionRef.current?.attempt === attempt) return;
        sessionRef.current?.stop();
        sessionRef.current = null;
        if (!video || !navigator.mediaDevices?.getUserMedia) return;

        const session = startTrackingSession(
            video, () => videoRef.current, reportStatus, results => onResultsRef.current(results)
        );
        sessionRef.current = { ...session, attempt };
    });

    return { status, retry };
}

// Bật webcam + MediaPipe Hands, gọi onResults(results) cho mỗi frame.
// MediaPipe được nạp động bằng loadMediaPipe() ở trên.
// Trả về trạng thái camera: 'starting' | 'live' | 'denied' | 'nocam' | 'busy' | 'insecure' | 'error'.
export function useHandTracking(opts) {
    return useHandTrackingControl(opts).status;
}
