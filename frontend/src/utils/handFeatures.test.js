// Chạy: npm test (node --test). Kiểm tra các phép biến đổi quyết định độ chính xác nhận diện.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startTrackingSession } from '../hooks/useHandTracking.js';
import {
    confidenceFromDistance,
    DIST_THRESHOLD,
    drawHands,
    extractFeatures,
    isValidSample,
    knnPredict,
    normalizeFeatures,
    rotateFeatures,
    recordingSlot,
    collectRecordingFrame,
    selectPrimaryHand,
} from './handFeatures.js';

const dataset = JSON.parse(fs.readFileSync(new URL('../../public/data/sign_alphabet_dataset.json', import.meta.url), 'utf8'));
const oneHand = dataset.find(s => s.features.slice(0, 63).every(v => v === 0)); // chỉ có tay ở ô "phải"
const close = (a, b, eps = 1e-9) => a.every((v, i) => Math.abs(v - b[i]) < eps);

// Dựng lại landmarks của một mẫu ở khung W×H (cùng cỡ tay so với cạnh ngắn như lúc ghi)
function simulate(f, W, H, handedness = 'Left') {
    const offset = f.slice(63).some(v => v !== 0) ? 63 : 0;
    const s = Math.min(W, H) / 720, lm = [];
    for (let k = 0; k < 21; k++) {
        lm.push({
            x: 0.5 + f[offset + 3 * k] * 1280 * s / W,
            y: 0.5 + f[offset + 3 * k + 1] * 720 * s / H,
            z: f[offset + 3 * k + 2] * 1280 * s / W,
        });
    }
    return { image: { width: W, height: H }, multiHandLandmarks: [lm], multiHandedness: [{ label: handedness }] };
}

test('cleaned dataset has zero all-zero and zero two-handed samples, all valid', () => {
    assert.ok(dataset.length >= 1290);
    for (const s of dataset) {
        assert.equal(isValidSample(s), true);
        const hasL = s.features.slice(0, 63).some(v => v !== 0);
        const hasR = s.features.slice(63).some(v => v !== 0);
        assert.equal(hasL !== hasR, true, `sample ${s.label} must be strictly single-hand`);
    }
    assert.equal(isValidSample({ label: 'K', features: new Array(126).fill(0) }), false);
});

test('khung dọc/4:3 cho cùng vector với khung 16:9 lúc ghi mẫu', () => {
    const base = extractFeatures(simulate(oneHand.features, 1280, 720));
    for (const [W, H] of [[720, 1280], [640, 480], [480, 640]]) {
        assert.ok(close(extractFeatures(simulate(oneHand.features, W, H)), base), `${W}x${H}`);
    }
});

test('tay gần/xa camera không đổi đặc trưng', () => {
    const n = normalizeFeatures(oneHand.features);
    assert.ok(close(normalizeFeatures(oneHand.features.map(v => v * 1.3)), n));
    assert.ok(close(normalizeFeatures(oneHand.features.map(v => v * 0.75)), n));
});

test('dùng tay kia (ảnh gương) cho cùng đặc trưng', () => {
    const f = oneHand.features;
    const mirrored = [...f.slice(63).map((v, i) => (i % 3 === 0 ? -v : v)), ...new Array(63).fill(0)];
    assert.ok(close(normalizeFeatures(mirrored), normalizeFeatures(f)));
});

test('isotropic normalization preserves hand geometry under 90° rotation', () => {
    const n0 = normalizeFeatures(oneHand.features);
    const n90 = normalizeFeatures(rotateFeatures(oneHand.features, 90));
    // Procrustes RMS radius across all 21 landmarks is always 1.0 in square space
    const rmsOf = (v) => Math.sqrt(Array.from({ length: 21 }, (_, k) => v[2 * k] ** 2 + v[2 * k + 1] ** 2).reduce((a, b) => a + b, 0) / 21);
    assert.ok(Math.abs(rmsOf(n0) - 1) < 1e-9);
    assert.ok(Math.abs(rmsOf(n90) - 1) < 1e-9);
    // Every landmark distance from wrist must be invariant under 90° rotation
    for (let k = 0; k < 21; k++) {
        const d0 = Math.hypot(n0[2 * k], n0[2 * k + 1]);
        const d90 = Math.hypot(n90[2 * k], n90[2 * k + 1]);
        assert.ok(Math.abs(d0 - d90) < 1e-9, `landmark ${k}`);
    }
});

test('selectPrimaryHand, extractFeatures, and normalizeFeatures respect preferredHand and duplicate labels', () => {
    const makeHand = (scale, wristY = 0.5) => Array.from({ length: 21 }, (_, k) => ({
        x: 0.5 + (k === 9 ? 0.02 * scale : 0.005 * k * scale),
        y: wristY - (k === 9 ? 0.1 * scale : 0.005 * k * scale),
        z: 0,
    }));
    const leftHandLm = makeHand(1.0);  // user's left hand -> MediaPipe 'Right'
    const rightHandLm = makeHand(1.0); // user's right hand -> MediaPipe 'Left'
    const twoHands = {
        image: { width: 1280, height: 720 },
        multiHandLandmarks: [leftHandLm, rightHandLm],
        multiHandedness: [{ label: 'Right' }, { label: 'Left' }],
    };

    assert.equal(selectPrimaryHand(twoHands, 'right'), 1);
    assert.equal(selectPrimaryHand(twoHands, 'left'), 0);

    const featRight = extractFeatures(twoHands, { preferredHand: 'right' });
    const featLeft = extractFeatures(twoHands, { preferredHand: 'left' });
    assert.equal(featRight.slice(0, 63).every(v => v === 0), true);
    assert.equal(featRight.slice(63).some(v => v !== 0), true);
    assert.equal(featLeft.slice(0, 63).some(v => v !== 0), true);
    assert.equal(featLeft.slice(63).every(v => v === 0), true);

    // Raw two-hand vector respects preferredHand in normalizeFeatures
    const bothRaw = extractFeatures(twoHands, { allHands: true });
    assert.equal(bothRaw.slice(0, 63).some(v => v !== 0), true);
    assert.equal(bothRaw.slice(63).some(v => v !== 0), true);
    const normR = normalizeFeatures(bothRaw, 'right');
    const normL = normalizeFeatures(bothRaw, 'left');
    assert.ok(close(normR.slice(0, 42), normalizeFeatures(featRight).slice(0, 42)));
    assert.ok(close(normL.slice(0, 42), normalizeFeatures(featLeft).slice(0, 42)));

    // Duplicate handedness: never silently overwrite; pick greater palm span
    const smallHand = makeHand(0.5);
    const bigHand = makeHand(1.8);
    const dupRightFirst = {
        image: { width: 1280, height: 720 },
        multiHandLandmarks: [bigHand, smallHand],
        multiHandedness: [{ label: 'Left' }, { label: 'Left' }],
    };
    assert.equal(selectPrimaryHand(dupRightFirst, 'right'), 0);
    const dupExtracted = extractFeatures(dupRightFirst, { preferredHand: 'right' });
    const singleBig = extractFeatures({
        image: { width: 1280, height: 720 },
        multiHandLandmarks: [bigHand],
        multiHandedness: [{ label: 'Left' }],
    });
    assert.ok(close(dupExtracted, singleBig));
});

test('độ chính xác bỏ-một-mẫu ≥ 97% kể cả khi cổ tay nghiêng 15°', () => {
    const picks = dataset.filter((_, i) => i % 13 === 0);
    let ok = 0, okTilt = 0;
    for (const s of picks) {
        const rest = dataset.filter(d => d !== s);
        if (knnPredict(s.features, rest).label === s.label) ok++;
        if (knnPredict(rotateFeatures(s.features, 15), rest).label === s.label) okTilt++;
    }
    assert.ok(ok / picks.length >= 0.97, `gốc ${ok}/${picks.length}`);
    assert.ok(okTilt / picks.length >= 0.97, `nghiêng ${okTilt}/${picks.length}`);
});

test('chữ cúi xuống (P và Q) không bị co ngắn lòng bàn tay làm từ chối nhận diện', () => {
    for (const letter of ['P', 'Q']) {
        const samples = dataset.filter(s => s.label === letter);
        let ok = 0;
        for (const s of samples) {
            const rest = dataset.filter(d => d !== s);
            if (knnPredict(s.features, rest).label === letter) ok++;
        }
        assert.ok(ok / samples.length >= 0.95, `${letter}: ${ok}/${samples.length}`);
    }
});

test('knnPredict deduplicates votes by original sample index across rotations', () => {
    const query = oneHand.features;
    const nearby = [...query];
    nearby[63 + 12] += 0.015;
    // 1 noisy exact sample (rotated 5x) must only get 1 vote, so 2 nearby 'real' samples win 2-1 at k=3
    const samples = [
        { label: 'noise', features: query },
        { label: 'real', features: nearby },
        { label: 'real', features: [...nearby] },
    ];
    const pred = knnPredict(query, samples, 3, Infinity);
    assert.equal(pred.label, 'real');
});

test('confidenceFromDistance maps distance to 0..100 integer score', () => {
    assert.equal(confidenceFromDistance(0), 100);
    assert.equal(confidenceFromDistance(DIST_THRESHOLD), 0);
    assert.equal(confidenceFromDistance(DIST_THRESHOLD * 2), 0);
    assert.equal(confidenceFromDistance(DIST_THRESHOLD / 2), 50);
    assert.equal(confidenceFromDistance(NaN), 0);
    assert.equal(confidenceFromDistance(-0.1), 0);
});

test('drawHands works safely with omitted colors argument', (t) => {
    const calls = { connectors: 0, landmarks: 0 };
    const oldWin = Object.getOwnPropertyDescriptor(globalThis, 'window');
    Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: {
            HAND_CONNECTIONS: [],
            drawConnectors: (_ctx, _lm, _conn, opts) => { assert.ok(opts.color); calls.connectors++; },
            drawLandmarks: (_ctx, _lm, opts) => { assert.ok(opts.radius > 0); calls.landmarks++; },
        },
    });
    t.after(() => {
        if (oldWin) Object.defineProperty(globalThis, 'window', oldWin);
        else delete globalThis.window;
    });
    const ctx = { save() {}, restore() {}, clearRect() {}, translate() {}, scale() {}, drawImage() {} };
    const canvas = { width: 1280, height: 720, getContext: () => ctx };
    const res = simulate(oneHand.features, 1280, 720);
    assert.doesNotThrow(() => drawHands(canvas, res));
    assert.equal(calls.connectors, 1);
    assert.equal(calls.landmarks, 1);
});

test('reference-space rotations use square image units on both hands and preserve depth', () => {
    for (const [w, h] of [[1280, 720], [720, 1280], [640, 480]]) {
        const raw = extractFeatures(simulate(oneHand.features, w, h));
        const rotated = rotateFeatures(raw, 90);
        for (let i = 0; i < raw.length; i += 3) {
            assert.ok(Math.abs(rotated[i] * 1280 + raw[i + 1] * 720) < 1e-9);
            assert.ok(Math.abs(rotated[i + 1] * 720 - raw[i] * 1280) < 1e-9);
            assert.equal(rotated[i + 2], raw[i + 2]);
        }
        assert.ok(close(rotateFeatures(rotated, -90), raw));
    }
});

test('prototype names are valid votes, without writing inherited objects', () => {
    for (const label of ['constructor', '__proto__', 'toString']) {
        assert.deepEqual(knnPredict(oneHand.features, [{ label, features: oneHand.features }], 1), { label, distance: 0 });
    }
});

test('threshold and reported distance belong to the winning label', () => {
    const query = oneHand.features, other = [...query];
    other[63 + 12] += 0.06;
    const exact = { label: 'near', features: query }, winner = { label: 'winner', features: other };
    const samples = [exact, winner, winner, winner];
    const expected = knnPredict(query, [winner], 1, Infinity).distance;
    assert.ok(expected > 0);
    assert.deepEqual(knnPredict(query, samples, 20, expected), { label: 'winner', distance: expected });
    assert.deepEqual(knnPredict(query, samples, 20, expected / 2), { label: null, distance: expected });
});

test('recording slots reject lost or ambiguous hands and ignore detector ordering', () => {
    const slot = (...labels) => recordingSlot({ multiHandLandmarks: labels.map(() => []), multiHandedness: labels.map(label => ({ label })) });
    assert.equal(slot(), null);
    assert.equal(slot(undefined), null);
    assert.equal(slot('Left', 'Left'), null);
    assert.notEqual(slot('Left'), slot('Right'));
    assert.notEqual(slot('Right'), slot('Left', 'Right'));
    assert.equal(slot('Left', 'Right'), slot('Right', 'Left'));
});

const tick = () => new Promise(resolve => setTimeout(resolve, 0));
function cameraFixture(t, options = {}) {
    let queued = null, mutation = null, callback = null;
    const trackListeners = new Map();
    const observed = { statuses: [], frames: 0, results: 0, stopped: 0, closed: 0, observeTarget: null, observeOpts: null };
    const track = {
        readyState: 'live',
        stop: () => { track.readyState = 'ended'; observed.stopped++; },
        addEventListener: (ev, fn) => trackListeners.set(ev, fn),
        removeEventListener: (ev, fn) => { if (trackListeners.get(ev) === fn) trackListeners.delete(ev); },
    };
    const stream = { getTracks: () => [track] };
    const parentElement = options.parentElement ?? { id: 'tray' };
    const video = {
        isConnected: true,
        parentElement,
        ownerDocument: { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} },
        srcObject: null,
        readyState: 2,
        currentTime: 0,
        play: options.play ?? (() => Promise.resolve()),
    };
    const globals = {
        navigator: { mediaDevices: { getUserMedia: options.acquire ?? (() => Promise.resolve(stream)) } },
        window: {
            Hands: class {
                setOptions() {}
                onResults(fn) { callback = fn; }
                async send() { observed.frames++; await options.send?.(); callback({}); }
                close() { observed.closed++; }
            },
            drawConnectors: () => {},
            drawLandmarks: () => {},
            HAND_CONNECTIONS: [],
            ...(options.windowOverrides ?? {}),
        },
        MutationObserver: class {
            constructor(fn) { mutation = fn; }
            observe(target, opts) { observed.observeTarget = target; observed.observeOpts = opts; }
            disconnect() {}
        },
        requestAnimationFrame(fn) { queued = fn; return 1; },
        cancelAnimationFrame() { queued = null; },
    };
    for (const [key, value] of Object.entries(globals)) {
        const old = Object.getOwnPropertyDescriptor(globalThis, key);
        Object.defineProperty(globalThis, key, { configurable: true, value });
        t.after(() => { if (old) Object.defineProperty(globalThis, key, old); else delete globalThis[key]; });
    }
    const onResults = options.onResults ?? (() => observed.results++);
    const session = startTrackingSession(video, () => video, status => observed.statuses.push(status), onResults, async () => {});
    return {
        video, stream, track, observed, session,
        detach() { video.isConnected = false; mutation(); },
        endTrack() { track.readyState = 'ended'; trackListeners.get('ended')?.(); },
        async frame(time) { assert.ok(queued); const fn = queued; queued = null; video.currentTime = time; await fn(); },
        pending: () => queued !== null,
    };
}

test('camera deduplicates fallback timestamps, scopes observer to parentElement, and stops tracks on tray removal', async t => {
    const c = cameraFixture(t); await tick();
    assert.equal(c.observed.observeTarget, c.video.parentElement);
    assert.deepEqual(c.observed.observeOpts, { childList: true, subtree: false });
    for (const time of [0, 0, 1, 1]) await c.frame(time);
    assert.equal(c.observed.frames, 2);
    assert.deepEqual(c.observed.statuses, ['starting', 'live']);
    c.detach(); await tick();
    assert.equal(c.observed.stopped, 1); assert.equal(c.video.srcObject, null);
    assert.equal(c.observed.closed, 1); assert.equal(c.pending(), false);
    c.session.stop(); assert.equal(c.observed.stopped, 1);
});

test('acquisition after teardown releases late stream without attaching', async t => {
    let grant; const c = cameraFixture(t, { acquire: () => new Promise(resolve => { grant = resolve; }) });
    await tick(); c.session.stop(); grant(c.stream); await tick();
    assert.equal(c.observed.stopped, 1); assert.equal(c.video.srcObject, null);
    assert.deepEqual(c.observed.statuses, ['starting']); assert.equal(c.pending(), false);
});

for (const fault of ['play', 'send']) test(fault + ' failure releases resources and reports error', async t => {
    const c = cameraFixture(t, { [fault]: () => Promise.reject(Error(fault)) }); await tick();
    if (fault === 'send') await c.frame(0);
    await tick(); assert.deepEqual(c.observed.statuses, ['starting', 'error']);
    assert.equal(c.observed.stopped, 1); assert.equal(c.observed.closed, 1);
    assert.equal(c.video.srcObject, null); assert.equal(c.pending(), false);
});

test('teardown during inference stops tracks immediately and ignores stale results', async t => {
    let finish; const c = cameraFixture(t, { send: () => new Promise(r => { finish = r; }) }); await tick();
    const inFlight = c.frame(0); c.detach(); assert.equal(c.observed.stopped, 1);
    assert.equal(c.observed.closed, 0); finish(); await inFlight; await tick();
    assert.equal(c.observed.closed, 1); assert.equal(c.observed.results, 0);
    assert.deepEqual(c.observed.statuses, ['starting']); assert.equal(c.pending(), false);
});

test('onResults errors are isolated and do not kill the camera stream', async t => {
    let calls = 0;
    const origError = console.error;
    console.error = () => {};
    t.after(() => { console.error = origError; });
    const c = cameraFixture(t, {
        onResults: () => {
            calls++;
            if (calls === 1) throw new TypeError('draw boom');
        },
    });
    await tick();
    await c.frame(1);
    await c.frame(2);
    assert.equal(calls, 2);
    assert.deepEqual(c.observed.statuses, ['starting', 'live']);
    assert.equal(c.observed.stopped, 0);
    assert.equal(c.pending(), true);
    c.session.stop();
});

test('OverconstrainedError retries with generic { video: true } constraints', async t => {
    let attempts = 0;
    let streamRef = null;
    const c = cameraFixture(t, {
        acquire: async (constraints) => {
            attempts++;
            if (attempts === 1) {
                const err = new Error('overconstrained');
                err.name = 'OverconstrainedError';
                throw err;
            }
            assert.deepEqual(constraints, { video: true });
            streamRef = { getTracks: () => [{ stop() {} }] };
            return streamRef;
        },
    });
    await tick();
    await c.frame(1);
    assert.equal(attempts, 2);
    assert.deepEqual(c.observed.statuses, ['starting', 'live']);
    assert.equal(c.video.srcObject, streamRef);
    c.session.stop();
});

test('track ended transitions cleanly to error and stops session', async t => {
    const c = cameraFixture(t); await tick();
    await c.frame(1);
    assert.deepEqual(c.observed.statuses, ['starting', 'live']);
    c.endTrack();
    await tick();
    assert.deepEqual(c.observed.statuses, ['starting', 'live', 'error']);
    assert.equal(c.video.srcObject, null);
    assert.equal(c.pending(), false);
});

test('missing MediaPipe drawing globals reports error cleanly', async t => {
    const c = cameraFixture(t, { windowOverrides: { drawConnectors: undefined } });
    await tick();
    assert.deepEqual(c.observed.statuses, ['starting', 'error']);
});

test('15 consecutive samples cannot include an old slot, a lost hand, or an old stream', () => {
    const buffer = { frames: [], slot: null, stream: null };
    const stream = {}, frame = simulate(oneHand.features, 1280, 720);
    const run = (results, count, source = stream) => {
        for (let i = 0; i < count; i++) collectRecordingFrame(buffer, results, source);
        return buffer.frames.length;
    };
    assert.equal(run(frame, 14), 14);
    assert.equal(run({ multiHandLandmarks: [] }, 1), 0);
    assert.equal(run(frame, 14), 14);
    const other = { ...frame, multiHandedness: [{ label: 'Right' }] };
    assert.equal(run(other, 1), 1);
    assert.equal(run(other, 13), 14);
    const replacement = {};
    assert.equal(run(other, 1, replacement), 1);
    assert.equal(run(other, 14, replacement), 15);
    assert.ok(buffer.frames.every(features => close(features, extractFeatures(other))));
});
