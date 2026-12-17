// Chạy: npm test. Kiểm tra gợi ý chỉnh ngón trên bộ mẫu thật.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { coachFingers, createFingerSmoother, drawFingerHints, primaryHandIndex } from './fingerCoach.js';

const dataset = JSON.parse(fs.readFileSync(new URL('../../public/data/sign_alphabet_dataset.json', import.meta.url), 'utf8'));
const sample = l => dataset.find(s => s.label === l);
const off = res => res.filter(f => f.ratio > 1).map(f => f.id);

test('tay đúng dáng chữ cần làm: không ngón nào bị báo lệch', () => {
    for (const l of ['A', 'B', 'L', 'Y']) assert.deepEqual(off(coachFingers(sample(l).features, l, dataset)), [], l);
});

test('giơ B (xoè 4 ngón) khi cần A (nắm tay): báo 4 ngón, gợi ý gập lại', () => {
    const res = coachFingers(sample('B').features, 'A', dataset);
    for (const id of ['index', 'middle', 'ring', 'pinky']) {
        const f = res.find(x => x.id === id);
        assert.ok(f.ratio > 1, `${id} phải lệch`);
        assert.equal(f.action, 'curl', `${id} phải gập lại`);
    }
});

test('giơ A khi cần B: gợi ý duỗi các ngón ra', () => {
    const res = coachFingers(sample('A').features, 'B', dataset);
    assert.equal(res.find(x => x.id === 'index').action, 'extend');
});

test('sideways straight finger (H when target is U) suggests move rather than extend', () => {
    const res = coachFingers(sample('H').features, 'U', dataset);
    const idx = res.find(x => x.id === 'index');
    assert.notEqual(idx.action, 'extend');
});

test('không có tay hoặc chữ không có mẫu: trả null', () => {
    assert.equal(coachFingers(new Array(126).fill(0), 'A', dataset), null);
    assert.equal(coachFingers(sample('A').features, 'J', dataset.filter(s => s.label !== 'J')), null);
});

test('làm mượt: một khung lệch thoáng qua không bật vệt đỏ, lệch liên tục mới bật', () => {
    const sm = createFingerSmoother(0.3);
    const ok = [{ id: 'thumb', ratio: 0.5 }];
    sm.update(ok);
    assert.deepEqual(sm.update([{ id: 'thumb', ratio: 2 }]).map(f => f.id), []);
    let r;
    for (let i = 0; i < 6; i++) r = sm.update([{ id: 'thumb', ratio: 2 }]);
    assert.deepEqual(r.map(f => f.id), ['thumb']);
});

test('createFingerSmoother resets EMA state automatically when target changes', () => {
    const sm = createFingerSmoother(0.3);
    let r;
    for (let i = 0; i < 6; i++) r = sm.update([{ id: 'index', ratio: 2.0, action: 'curl' }], 'A');
    assert.deepEqual(r.map(f => f.id), ['index']);
    // Switching target to 'B' must clear prior EMA hysteresis immediately
    const afterSwitch = sm.update([{ id: 'index', ratio: 1.0, action: 'move' }], 'B');
    assert.deepEqual(afterSwitch, []);
});

test('tay chính: hỗ trợ cả tay phải mặc định và tay trái khi preferredHand = left', () => {
    const two = { multiHandLandmarks: [[], []], multiHandedness: [{ label: 'Right' }, { label: 'Left' }] };
    assert.equal(primaryHandIndex(two), 1);
    assert.equal(primaryHandIndex(two, 'right'), 1);
    assert.equal(primaryHandIndex(two, 'left'), 0);
    assert.equal(primaryHandIndex({ multiHandLandmarks: [[]], multiHandedness: [{ label: 'Right' }] }), 0);
    assert.equal(primaryHandIndex({}), -1);
});

test('drawFingerHints draws high-contrast dual-ring markers using preferredHand', () => {
    const ops = { dash: 0, arc: 0, stroke: 0, fill: 0 };
    const ctx = {
        save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {},
        setLineDash(arr) { if (arr.length) ops.dash++; },
        arc() { ops.arc++; },
        stroke() { ops.stroke++; },
        fill() { ops.fill++; },
    };
    const canvas = { width: 1280, height: 720, getContext: () => ctx };
    const lm = Array.from({ length: 21 }, (_, k) => ({ x: 0.5 + k * 0.01, y: 0.5 - k * 0.01, z: 0 }));
    drawFingerHints(canvas, { multiHandLandmarks: [lm], multiHandedness: [{ label: 'Right' }] }, ['index'], 'left');
    // 4 joints × 2 rings (dashed outer + solid inner) = 8 arcs and 4 dashed strokes
    assert.equal(ops.dash, 4);
    assert.equal(ops.arc, 8);
    assert.ok(ops.fill >= 4);
});
