// Chạy: npm test (node --test). Kiểm tra các phép biến đổi quyết định độ chính xác nhận diện.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { extractFeatures, knnPredict, normalizeFeatures, rotateFeatures } from './handFeatures.js';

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
