// Chạy: npm test (node --test). Kiểm tra các phép biến đổi quyết định độ chính xác nhận diện.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startTrackingSession } from '../hooks/useHandTracking.js';
import { extractFeatures, knnPredict, normalizeFeatures, rotateFeatures, recordingSlot, collectRecordingFrame } from './handFeatures.js';

const dataset = JSON.parse(fs.readFileSync(new URL('../../public/data/sign_alphabet_dataset.json', import.meta.url), 'utf8'));
const oneHand = dataset.find(s => s.features.slice(0, 63).every(v => v === 0)); // chỉ có tay ở ô "phải"
const close = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9);

// Dựng lại landmarks của một mẫu ở khung W×H (cùng cỡ tay so với cạnh ngắn như lúc ghi)
function simulate(f, W, H) {
    const s = Math.min(W, H) / 720, lm = [];
    for (let k = 0; k < 21; k++) lm.push({ x: 0.5 + f[63 + 3 * k] * 1280 * s / W, y: 0.5 + f[64 + 3 * k] * 720 * s / H, z: f[65 + 3 * k] * 1280 * s / W });
    return { image: { width: W, height: H }, multiHandLandmarks: [lm], multiHandedness: [{ label: 'Left' }] };
}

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

test('độ chính xác bỏ-một-mẫu ≥ 93% kể cả khi cổ tay nghiêng 15°', () => {
    const picks = dataset.filter((_, i) => i % 13 === 0);
    let ok = 0, okTilt = 0;
    for (const s of picks) {
        const rest = dataset.filter(d => d !== s);
        if (knnPredict(s.features, rest).label === s.label) ok++;
        if (knnPredict(rotateFeatures(s.features, 15), rest).label === s.label) okTilt++;
    }
    assert.ok(ok / picks.length >= 0.93, `gốc ${ok}/${picks.length}`);
    assert.ok(okTilt / picks.length >= 0.93, `nghiêng ${okTilt}/${picks.length}`);
});

test('reference-space rotations use square image units on both hands and preserve depth', () => {
    for (const [w,h] of [[1280,720],[720,1280],[640,480]]) {
        const raw = extractFeatures(simulate(oneHand.features,w,h));
        const rotated = rotateFeatures(raw,90);
        for (let i=0; i<raw.length; i+=3) {
            assert.ok(Math.abs(rotated[i]*1280 + raw[i+1]*720) < 1e-9);
            assert.ok(Math.abs(rotated[i+1]*720 - raw[i]*1280) < 1e-9);
            assert.equal(rotated[i+2],raw[i+2]);
        }
        assert.ok(close(rotateFeatures(rotated,-90),raw));
    }
});

test('prototype names are valid votes, without writing inherited objects', () => {
    for (const label of ['constructor','__proto__','toString']) {
        assert.deepEqual(knnPredict(oneHand.features,[{label,features:oneHand.features}],1),{label,distance:0});
    }
});

test('threshold and reported distance belong to the winning label', () => {
    const query = oneHand.features, other = [...query];
    other[63+12] += 0.06;
    const exact = {label:'near',features:query}, winner = {label:'winner',features:other};
    const samples = [exact,winner,winner,winner];
    const expected = knnPredict(query,[winner],1,Infinity).distance;
    assert.ok(expected>0);
    assert.deepEqual(knnPredict(query,samples,20,expected),{label:'winner',distance:expected});
    assert.deepEqual(knnPredict(query,samples,20,expected/2),{label:null,distance:expected});
});

test('recording slots reject lost or ambiguous hands and ignore detector ordering', () => {
    const slot = (...labels) => recordingSlot({multiHandLandmarks:labels.map(()=>[]),multiHandedness:labels.map(label=>({label}))});
    assert.equal(slot(),null);
    assert.equal(slot(undefined),null);
    assert.equal(slot('Left','Left'),null);
    assert.notEqual(slot('Left'),slot('Right'));
    assert.notEqual(slot('Right'),slot('Left','Right'));
    assert.equal(slot('Left','Right'),slot('Right','Left'));
});

const tick = () => new Promise(resolve => setTimeout(resolve,0));
function cameraFixture(t, options = {}) {
    let queued = null, mutation = null, callback = null;
    const observed = { statuses:[], frames:0, results:0, stopped:0, closed:0 };
    const stream = { getTracks: () => [{stop: () => observed.stopped++}] };
    const video = { isConnected:true, ownerDocument:{}, srcObject:null, readyState:2, currentTime:0,
        play: options.play ?? (() => Promise.resolve()) };
    const globals = {
        navigator:{mediaDevices:{getUserMedia: options.acquire ?? (() => Promise.resolve(stream))}},
        window:{ Hands: class {
            setOptions() {}
            onResults(fn) { callback=fn; }
            async send() { observed.frames++; await options.send?.(); callback({}); }
            close() { observed.closed++; }
        }},
        MutationObserver:class { constructor(fn){ mutation=fn; } observe() {} disconnect() {} },
        requestAnimationFrame(fn){ queued=fn; return 1; },
        cancelAnimationFrame(){ queued=null; },
    };
    for (const [key,value] of Object.entries(globals)) {
        const old = Object.getOwnPropertyDescriptor(globalThis,key);
        Object.defineProperty(globalThis,key,{configurable:true,value});
        t.after(() => { if(old) Object.defineProperty(globalThis,key,old); else delete globalThis[key]; });
    }
    const session = startTrackingSession(video,()=>video,status=>observed.statuses.push(status),()=>observed.results++,async()=>{});
    return { video, stream, observed, session, detach(){video.isConnected=false;mutation();},
        async frame(time){ assert.ok(queued); const fn=queued; queued=null;video.currentTime=time;await fn(); },
        pending:()=>queued!==null };
}
test('camera deduplicates fallback timestamps and stops tracks on tray removal',async t=>{
    const c=cameraFixture(t); await tick();
    for(const time of [0,0,1,1]) await c.frame(time);
    assert.equal(c.observed.frames,2);
    assert.deepEqual(c.observed.statuses,['starting','live']);
    c.detach(); await tick();
    assert.equal(c.observed.stopped,1); assert.equal(c.video.srcObject,null);
    assert.equal(c.observed.closed,1); assert.equal(c.pending(),false);
    c.session.stop(); assert.equal(c.observed.stopped,1);
});
test('acquisition after teardown releases late stream without attaching',async t=>{
    let grant; const c=cameraFixture(t,{acquire:()=>new Promise(resolve=>{grant=resolve;})});
    await tick(); c.session.stop(); grant(c.stream); await tick();
    assert.equal(c.observed.stopped,1);assert.equal(c.video.srcObject,null);
    assert.deepEqual(c.observed.statuses,['starting']);assert.equal(c.pending(),false);
});
for(const fault of ['play','send']) test(fault+' failure releases resources and reports error',async t=>{
    const c=cameraFixture(t,{[fault]:()=>Promise.reject(Error(fault))});await tick();
    if(fault==='send') await c.frame(0);
    await tick(); assert.deepEqual(c.observed.statuses,['starting','error']);
    assert.equal(c.observed.stopped,1);assert.equal(c.observed.closed,1);
    assert.equal(c.video.srcObject,null);assert.equal(c.pending(),false);
});
test('teardown during inference stops tracks immediately and ignores stale results',async t=>{
    let finish;const c=cameraFixture(t,{send:()=>new Promise(r=>{finish=r;})});await tick();
    const inFlight=c.frame(0);c.detach();assert.equal(c.observed.stopped,1);
    assert.equal(c.observed.closed,0);finish();await inFlight; await tick();
    assert.equal(c.observed.closed,1);assert.equal(c.observed.results,0);
    assert.deepEqual(c.observed.statuses,['starting']);assert.equal(c.pending(),false);
});

test('15 consecutive samples cannot include an old slot, a lost hand, or an old stream', () => {
    const buffer = { frames:[], slot:null, stream:null };
    const stream = {}, frame = simulate(oneHand.features, 1280, 720);
    const run = (results, count, source=stream) => {
        for(let i=0; i<count; i++) collectRecordingFrame(buffer, results, source);
        return buffer.frames.length;
    };
    assert.equal(run(frame,14),14);
    assert.equal(run({multiHandLandmarks:[]},1),0);
    assert.equal(run(frame,14),14);
    const other = {...frame,multiHandedness:[{label:'Right'}]};
    assert.equal(run(other,1),1);
    assert.equal(run(other,13),14);
    const replacement = {};
    assert.equal(run(other,1,replacement),1);
    assert.equal(run(other,14,replacement),15);
    assert.ok(buffer.frames.every(features => close(features,extractFeatures(other))));
});
