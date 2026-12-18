import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { createMotionTracker, isJHandshape, isZHandshape, matchJPath, matchZPath } from './motionRecognizer.js';

const DATASET = JSON.parse(
  fs.readFileSync(new URL('../../public/data/sign_alphabet_dataset.json', import.meta.url), 'utf8')
);

// Convert a 126-float dataset sample (wrist-relative) into 21 MediaPipe landmarks placed at (cx, cy).
function sampleToLandmarks(sample, cx = 0.5, cy = 0.5) {
  const firstHalf = sample.features.slice(0, 63);
  const secondHalf = sample.features.slice(63, 126);
  const hand = firstHalf.some(v => v !== 0) ? firstHalf : secondHalf;
  const lm = [];
  for (let i = 0; i < 21; i++) {
    lm.push({ x: cx + hand[i * 3], y: cy + hand[i * 3 + 1], z: hand[i * 3 + 2] });
  }
  return lm;
}

// Shift an entire hand so a specific fingertip landmark (20 for J, 8 for Z) sits at mirrored screen (mx, my).
function placeTipAt(baseLm, tipIdx, mx, my, scale = 1) {
  const scaled = baseLm.map(p => ({
    x: baseLm[0].x + (p.x - baseLm[0].x) * scale,
    y: baseLm[0].y + (p.y - baseLm[0].y) * scale,
    z: p.z * scale,
  }));
  const rawTargetX = 1 - mx;
  const dx = rawTargetX - scaled[tipIdx].x;
  const dy = my - scaled[tipIdx].y;
  return scaled.map(p => ({ x: p.x + dx, y: p.y + dy, z: p.z }));
}

function makeResults(lm, handedness = 'Left', w = 1280, h = 720) {
  return {
    image: { width: w, height: h },
    multiHandLandmarks: [lm],
    multiHandedness: [{ label: handedness }],
  };
}

test('handshape gates pass real dataset I (for J) and D (for Z) and reject open palm B / V / Y', () => {
  const iSamples = DATASET.filter(s => s.label === 'I');
  const dSamples = DATASET.filter(s => s.label === 'D');
  const bSamples = DATASET.filter(s => s.label === 'B');
  const vSamples = DATASET.filter(s => s.label === 'V');

  const iPass = iSamples.filter(s => isJHandshape(sampleToLandmarks(s))).length;
  const dPass = dSamples.filter(s => isZHandshape(sampleToLandmarks(s))).length;
  const bFalseJ = bSamples.filter(s => isJHandshape(sampleToLandmarks(s))).length;
  const bFalseZ = bSamples.filter(s => isZHandshape(sampleToLandmarks(s))).length;
  const vFalseZ = vSamples.filter(s => isZHandshape(sampleToLandmarks(s))).length;

  assert.ok(iPass / iSamples.length >= 0.90, `Expected >=90% real I samples to pass isJHandshape, got ${iPass}/${iSamples.length}`);
  assert.ok(dPass / dSamples.length >= 0.85, `Expected >=85% real D samples to pass isZHandshape, got ${dPass}/${dSamples.length}`);
  assert.equal(bFalseJ, 0, 'Open hand B must never pass J handshape gate');
  assert.equal(bFalseZ, 0, 'Open hand B must never pass Z handshape gate');
  assert.equal(vFalseZ, 0, 'Two-finger V must never pass Z handshape gate');
});

test('createMotionTracker recognizes right-hand and left-hand J strokes (both hook directions)', () => {
  const iSample = DATASET.find(s => s.label === 'I');
  const baseI = sampleToLandmarks(iSample);

  for (const [hookDir, handedness, preferredHand] of [[-1, 'Left', 'right'], [1, 'Right', 'left']]) {
    const tracker = createMotionTracker();
    const path = [];
    for (let k = 0; k <= 10; k++) path.push({ mx: 0.55, my: 0.28 + k * 0.028 });
    for (let k = 1; k <= 10; k++) {
      const a = (Math.PI * k) / 10;
      path.push({
        mx: 0.55 + hookDir * 0.08 * (1 - Math.cos(a)),
        my: 0.56 + 0.05 * Math.sin(a) - 0.11 * (k / 10),
      });
    }

    let detected = null;
    path.forEach((p, idx) => {
      const lm = placeTipAt(baseI, 20, p.mx, p.my);
      const out = tracker.update(makeResults(lm, handedness), { preferredHand, now: 1000 + idx * 35 });
      if (out.label) detected = out;
    });

    assert.equal(detected?.label, 'J', `Expected J for hookDir=${hookDir}, hand=${preferredHand}`);
    assert.ok(detected.confidence >= 65);
    assert.ok(detected.trail.length >= 6);
  }
});

test('createMotionTracker recognizes Z strokes in both horizontal directions and on portrait phone frames', () => {
  const dSample = DATASET.find(s => s.label === 'D');
  const baseD = sampleToLandmarks(dSample);

  const corners = (dir) => {
    const x0 = dir > 0 ? 0.36 : 0.64;
    const x1 = dir > 0 ? 0.64 : 0.36;
    return [
      { mx: x0, my: 0.28 },
      { mx: x1, my: 0.28 },
      { mx: x0, my: 0.62 },
      { mx: x1, my: 0.62 },
    ];
  };

  for (const [dir, w, h] of [[1, 1280, 720], [-1, 1280, 720], [1, 720, 1280]]) {
    const tracker = createMotionTracker();
    const c = corners(dir);
    const pts = [];
    for (let seg = 0; seg < 3; seg++) {
      for (let s = 0; s < 8; s++) {
        const u = s / 8;
        pts.push({
          mx: c[seg].mx + (c[seg + 1].mx - c[seg].mx) * u,
          my: c[seg].my + (c[seg + 1].my - c[seg].my) * u,
        });
      }
    }
    pts.push(c[3]);

    let detected = null;
    pts.forEach((p, idx) => {
      const lm = placeTipAt(baseD, 8, p.mx, p.my);
      const out = tracker.update(makeResults(lm, 'Left', w, h), { preferredHand: 'right', now: 2000 + idx * 35 });
      if (out.label) detected = out;
    });

    assert.equal(detected?.label, 'Z', `Expected Z for dir=${dir} at ${w}x${h}`);
    assert.ok(detected.confidence >= 65);
  }
});

test('static I and static D holds never falsely trigger J or Z', () => {
  const baseI = sampleToLandmarks(DATASET.find(s => s.label === 'I'));
  const baseD = sampleToLandmarks(DATASET.find(s => s.label === 'D'));

  for (const [lm, name] of [[baseI, 'I'], [baseD, 'D']]) {
    const tracker = createMotionTracker();
    for (let i = 0; i < 35; i++) {
      // Slight realistic hand tremor (~0.3% frame jitter)
      const jittered = lm.map(p => ({ x: p.x + Math.sin(i) * 0.002, y: p.y + Math.cos(i) * 0.002, z: p.z }));
      const out = tracker.update(makeResults(jittered), { now: 1000 + i * 33 });
      assert.equal(out.label, null, `Static ${name} hold must not trigger motion letter`);
    }
  }
});

test('open palm B moving along a J or Z path is rejected by handshape gate', () => {
  const baseB = sampleToLandmarks(DATASET.find(s => s.label === 'B'));
  const tracker = createMotionTracker();
  const c = [
    { mx: 0.35, my: 0.25 },
    { mx: 0.65, my: 0.25 },
    { mx: 0.35, my: 0.62 },
    { mx: 0.65, my: 0.62 },
  ];
  let idx = 0;
  for (let seg = 0; seg < 3; seg++) {
    for (let s = 0; s <= 8; s++) {
      const u = s / 8;
      const lm = placeTipAt(baseB, 8, c[seg].mx + (c[seg + 1].mx - c[seg].mx) * u, c[seg].my + (c[seg + 1].my - c[seg].my) * u);
      const out = tracker.update(makeResults(lm), { now: 1000 + (idx++) * 35 });
      assert.equal(out.label, null);
    }
  }
});

test('straight downward line and closed circle are rejected by matchJPath / matchZPath', () => {
  const straightDown = Array.from({ length: 16 }, (_, i) => ({ x: 0, y: i * 0.1 }));
  assert.equal(matchJPath(straightDown), null);
  assert.equal(matchZPath(straightDown), null);

  const circle = Array.from({ length: 24 }, (_, i) => {
    const a = (2 * Math.PI * i) / 23;
    return { x: Math.cos(a), y: Math.sin(a) };
  });
  assert.equal(matchJPath(circle), null);
  assert.equal(matchZPath(circle), null);
});
