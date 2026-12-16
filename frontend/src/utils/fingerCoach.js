// Chỉnh từng ngón: so tay đang giơ với mẫu chuẩn GẦN NHẤT của chữ cần làm, ngón nào lệch quá
// mức dao động bình thường giữa các mẫu cùng chữ thì báo, kèm gợi ý gập lại / duỗi ra / chỉnh vị trí.
// Dùng chung hệ đặc trưng đã chuẩn hoá với knnPredict (normalizeFeatures), nên tay gần/xa, trái/phải như nhau.
import { normalizeFeatures, rotateFeatures } from './handFeatures.js';

// Chỉ số landmark MediaPipe của từng ngón (gốc → đầu ngón)
export const FINGERS = [
    { id: 'thumb', joints: [1, 2, 3, 4] },
    { id: 'index', joints: [5, 6, 7, 8] },
    { id: 'middle', joints: [9, 10, 11, 12] },
    { id: 'ring', joints: [13, 14, 15, 16] },
    { id: 'pinky', joints: [17, 18, 19, 20] },
];
const REF_ANGLES = [0, -12, 12]; // chịu cổ tay hơi nghiêng như knnPredict
const TOL_PERCENTILE = 0.9;       // dao động của 90% mẫu cùng chữ được coi là đúng
const TIP_RATIO = 0.12;           // đầu ngón xa/gần cổ tay hơn mẫu 12% → gập lại / duỗi ra

const primary = f => normalizeFeatures(f).slice(0, 42);
const isEmpty = v => v.every(x => x === 0);

function fingerError(a, b, joints) {
    let sum = 0;
    for (const j of joints) sum += Math.hypot(a[2 * j] - b[2 * j], a[2 * j + 1] - b[2 * j + 1]);
    return sum / joints.length;
}
function handDist(a, b) {
    let sum = 0;
    for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; sum += d * d; }
    return sum;
}

// Mẫu chuẩn theo chữ + ngưỡng lệch cho từng ngón, tính một lần cho mỗi bộ mẫu
const cache = new WeakMap();
function prepare(dataset) {
    let p = cache.get(dataset);
    if (p) return p;
    const refs = new Map(), plain = new Map();
    for (const s of dataset) {
        const base = primary(s.features);
        if (isEmpty(base)) continue;
        if (!refs.has(s.label)) { refs.set(s.label, []); plain.set(s.label, []); }
        plain.get(s.label).push(base);
        for (const a of REF_ANGLES) refs.get(s.label).push(a ? primary(rotateFeatures(s.features, a)) : base);
    }
    // Ngưỡng: với mỗi mẫu, lấy mẫu cùng chữ gần nhất (không tính chính nó), đo lệch từng ngón
    const errs = FINGERS.map(() => []);
    for (const list of plain.values()) {
        list.forEach((v, i) => {
            let best = null, bestD = Infinity;
            list.forEach((w, k) => { if (k !== i) { const d = handDist(v, w); if (d < bestD) { bestD = d; best = w; } } });
            if (best) FINGERS.forEach((f, fi) => errs[fi].push(fingerError(v, best, f.joints)));
        });
    }
    const tol = errs.map(e => {
        e.sort((a, b) => a - b);
        return e.length ? Math.max(e[Math.floor(e.length * TOL_PERCENTILE)], 0.05) : 0.25;
    });
    p = { refs, tol };
    cache.set(dataset, p);
    return p;
}

// features: vector thô 126 số (extractFeatures). Trả null nếu không có tay hoặc chưa có mẫu của chữ.
// Kết quả: [{ id, ratio, action }] — ratio > 1 nghĩa là ngón lệch hơn mức bình thường.
export function coachFingers(features, target, dataset) {
    if (!dataset?.length || !target || features.every(v => v === 0)) return null;
    const q = primary(features);
    const { refs, tol } = prepare(dataset);
    const list = refs.get(target);
    if (isEmpty(q) || !list?.length) return null;
    let ref = list[0], bestD = Infinity;
    for (const r of list) { const d = handDist(q, r); if (d < bestD) { bestD = d; ref = r; } }
    return FINGERS.map((f, fi) => {
        const tip = f.joints[3];
        const mine = Math.hypot(q[2 * tip], q[2 * tip + 1]);
        const want = Math.hypot(ref[2 * tip], ref[2 * tip + 1]);
        const action = mine > want * (1 + TIP_RATIO) ? 'curl' : mine < want * (1 - TIP_RATIO) ? 'extend' : 'move';
        return { id: f.id, ratio: fingerError(q, ref, f.joints) / tol[fi], action };
    });
}

// Làm mượt giữa các khung hình để vệt đỏ không nhấp nháy: báo lệch khi > 1.15, hết lệch khi < 0.9
export function createFingerSmoother(alpha = 0.3) {
    const ema = new Map(), off = new Set();
    return {
        reset() { ema.clear(); off.clear(); },
        update(fingers) {
            if (!fingers) { ema.clear(); off.clear(); return null; }
            for (const f of fingers) {
                const v = ema.has(f.id) ? ema.get(f.id) + alpha * (f.ratio - ema.get(f.id)) : f.ratio;
                ema.set(f.id, v);
                if (v > 1.15) off.add(f.id);
                else if (v < 0.9) off.delete(f.id);
            }
            // Ngón lệch nhiều nhất trước
            return fingers.filter(f => off.has(f.id)).sort((a, b) => ema.get(b.id) - ema.get(a.id));
        },
    };
}

// Tay chính trong results (khớp với normalizeFeatures): tay MediaPipe gán "Left" (= tay phải thật) nếu có
export function primaryHandIndex(results) {
    const labels = (results.multiHandLandmarks ?? []).map((_, i) => results.multiHandedness?.[i]?.label);
    const i = labels.indexOf('Left');
    return i >= 0 ? i : (labels.length ? 0 : -1);
}

// Tô đỏ các ngón đang lệch lên canvas (sau drawHands, cùng phép lật gương)
export function drawFingerHints(canvas, results, offIds) {
    const i = primaryHandIndex(results);
    if (i < 0 || !offIds.length) return;
    const lm = results.multiHandLandmarks[i];
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    const pt = k => [(1 - lm[k].x) * W, lm[k].y * H];
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#F43F5E';
    ctx.fillStyle = '#F43F5E';
    ctx.shadowColor = 'rgba(244, 63, 94, .8)';
    ctx.shadowBlur = 14;
    ctx.lineWidth = Math.max(6, W / 160);
    for (const f of FINGERS) {
        if (!offIds.includes(f.id)) continue;
        ctx.beginPath();
        [0, ...f.joints].forEach((k, n) => { const [x, y] = pt(k); if (n) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
        ctx.stroke();
        const [tx, ty] = pt(f.joints[3]);
        ctx.beginPath();
        ctx.arc(tx, ty, ctx.lineWidth * 1.1, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

// Mỗi khung hình: chỉ chỉnh ngón khi máy chưa thấy đúng chữ cần làm (thấy đúng rồi thì im),
// tô đỏ ngón lệch lên canvas, trả danh sách ngón lệch (đã làm mượt) để hiện câu gợi ý.
export function coachFrame(smoother, canvas, results, features, { target, label, dataset }) {
    const off = smoother.update(target && label !== target ? coachFingers(features, target, dataset) : null) ?? [];
    drawFingerHints(canvas, results, off.map(f => f.id));
    return off;
}
