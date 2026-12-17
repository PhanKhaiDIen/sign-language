// Chỉnh từng ngón: so tay đang giơ với mẫu chuẩn GẦN NHẤT của chữ cần làm, ngón nào lệch quá
// mức dao động bình thường giữa các mẫu cùng chữ thì báo, kèm gợi ý gập lại / duỗi ra / chỉnh vị trí.
// Dùng chung hệ đặc trưng đẳng hướng đã chuẩn hoá với knnPredict (normalizeFeatures), nên tay gần/xa, trái/phải như nhau.
import { AUG_ANGLES, normalizeFeatures, rotateFeatures, selectPrimaryHand } from './handFeatures.js';

// Chỉ số landmark MediaPipe của từng ngón (gốc → đầu ngón)
export const FINGERS = [
    { id: 'thumb', joints: [1, 2, 3, 4] },
    { id: 'index', joints: [5, 6, 7, 8] },
    { id: 'middle', joints: [9, 10, 11, 12] },
    { id: 'ring', joints: [13, 14, 15, 16] },
    { id: 'pinky', joints: [17, 18, 19, 20] },
];
const REF_ANGLES = [0, ...AUG_ANGLES]; // khớp góc xoay với knnPredict: [-20, -10, 0, 10, 20]
const TOL_PERCENTILE = 0.9;            // dao động của 90% mẫu cùng chữ được coi là đúng
const TIP_RATIO = 0.14;                // đầu ngón xa/gần cổ tay hơn mẫu 14%
const EXT_DIFF_THRESHOLD = 0.14;       // chênh lệch độ duỗi khớp MCP/PIP/TIP (bất biến hướng xoay)

const primary = (f, preferredHand = 'right') => normalizeFeatures(f, preferredHand).slice(0, 42);
const isEmpty = v => v.every(x => x === 0);

function jointDist(v, a, b) {
    return Math.hypot(v[2 * a] - v[2 * b], v[2 * a + 1] - v[2 * b + 1]);
}

// Độ duỗi khớp trong không gian đẳng hướng (0..1): kết hợp tỉ số dây cung/đường gãy
// và góc gập tại khớp PIP (MCP→PIP vs PIP→TIP), nên ngón chỉ sang ngang (G, H) hay xuống (P, Q)
// vẫn nhận biết là đang duỗi thẳng thay vì bị báo nhầm "duỗi ra".
function fingerExtension(v, joints) {
    const [j0, j1, j2, j3] = joints;
    const s1 = jointDist(v, j0, j1);
    const s2 = jointDist(v, j1, j2);
    const s3 = jointDist(v, j2, j3);
    const path = s1 + s2 + s3;
    if (path < 1e-6) return 0.5;
    const chordRatio = Math.min(1, jointDist(v, j0, j3) / path);

    const ax = v[2 * j1] - v[2 * j0], ay = v[2 * j1 + 1] - v[2 * j0 + 1];
    const bx = v[2 * j3] - v[2 * j1], by = v[2 * j3 + 1] - v[2 * j1 + 1];
    const denom = Math.hypot(ax, ay) * Math.hypot(bx, by);
    const cosAngle = denom > 1e-6 ? Math.max(-1, Math.min(1, (ax * bx + ay * by) / denom)) : 1;
    const angleScore = (1 + cosAngle) / 2;

    return 0.5 * chordRatio + 0.5 * angleScore;
}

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
export function coachFingers(features, target, dataset, preferredHand = 'right') {
    if (!dataset?.length || !target || features.every(v => v === 0)) return null;
    const q = primary(features, preferredHand);
    const { refs, tol } = prepare(dataset);
    const list = refs.get(target);
    if (isEmpty(q) || !list?.length) return null;
    let ref = list[0], bestD = Infinity;
    for (const r of list) { const d = handDist(q, r); if (d < bestD) { bestD = d; ref = r; } }
    return FINGERS.map((f, fi) => {
        const tip = f.joints[3];
        const mine = Math.hypot(q[2 * tip], q[2 * tip + 1]);
        const want = Math.hypot(ref[2 * tip], ref[2 * tip + 1]);
        const extDiff = fingerExtension(q, f.joints) - fingerExtension(ref, f.joints);
        let action = 'move';
        if (extDiff > EXT_DIFF_THRESHOLD) {
            action = 'curl';
        } else if (extDiff < -EXT_DIFF_THRESHOLD) {
            action = 'extend';
        } else if (mine > want * (1 + TIP_RATIO) && extDiff >= -0.05) {
            action = 'curl';
        } else if (mine < want * (1 - TIP_RATIO) && extDiff <= 0.05) {
            action = 'extend';
        }
        return { id: f.id, ratio: fingerError(q, ref, f.joints) / tol[fi], action };
    });
}

// Làm mượt giữa các khung hình để vệt đỏ không nhấp nháy: báo lệch khi > 1.15, hết lệch khi < 0.9.
// Tự xoá trạng thái EMA mỗi khi đổi chữ mục tiêu (target).
export function createFingerSmoother(alpha = 0.3) {
    const ema = new Map(), off = new Set();
    let lastTarget;
    return {
        reset() { ema.clear(); off.clear(); lastTarget = undefined; },
        update(fingers, target) {
            if (target !== undefined && target !== lastTarget) {
                ema.clear();
                off.clear();
                lastTarget = target;
            }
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

// Tay chính trong results (dùng chung selectPrimaryHand với extractFeatures, không bao giờ lệch chỉ số)
export function primaryHandIndex(results, preferredHand = 'right') {
    return selectPrimaryHand(results, preferredHand);
}

// Tô nổi bật các ngón đang lệch lên canvas (sau drawHands, cùng phép lật gương).
// Vẽ đường viền trắng-hồng tương phản cao kèm vòng tròn nét đứt + chấm đặc ở khớp lệch
// để người mù màu vẫn phân biệt rõ với khung xương bàn tay bình thường.
export function drawFingerHints(canvas, results, offIds, preferredHand = 'right') {
    const i = selectPrimaryHand(results, preferredHand);
    if (i < 0 || !offIds.length) return;
    const lm = results.multiHandLandmarks[i];
    if (!lm?.length) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    const pt = k => [(1 - lm[k].x) * W, lm[k].y * H];
    const baseW = Math.max(5, W / 170);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const f of FINGERS) {
        if (!offIds.includes(f.id)) continue;

        // 1. Đường viền trắng bên ngoài để nổi bật trên cả nền sáng lẫn nền tối
        ctx.save();
        ctx.setLineDash?.([]);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.lineWidth = baseW + 3;
        ctx.beginPath();
        [0, ...f.joints].forEach((k, n) => { const [x, y] = pt(k); if (n) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
        ctx.stroke();

        // 2. Đường màu hồng đỏ bên trong
        ctx.strokeStyle = '#F43F5E';
        ctx.shadowColor = 'rgba(244, 63, 94, 0.75)';
        ctx.shadowBlur = 12;
        ctx.lineWidth = baseW;
        ctx.stroke();
        ctx.restore();

        // 3. Điểm đánh dấu kép (vòng tròn nét đứt trắng + chấm đặc hồng đỏ) cho khớp ngón lệch
        f.joints.forEach((jointIdx, ji) => {
            const [jx, jy] = pt(jointIdx);
            const isTip = ji === f.joints.length - 1;
            const innerR = isTip ? baseW * 0.95 : baseW * 0.62;
            const outerR = innerR + (isTip ? 4.5 : 3.2);

            ctx.save();
            // Vòng ngoài nét đứt trắng tương phản cao
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = isTip ? 2.4 : 1.8;
            ctx.setLineDash?.([4, 3]);
            ctx.beginPath();
            ctx.arc(jx, jy, outerR, 0, Math.PI * 2);
            ctx.stroke();

            // Chấm đặc hồng đỏ ở giữa + viền mảnh
            ctx.setLineDash?.([]);
            ctx.fillStyle = '#F43F5E';
            ctx.beginPath();
            ctx.arc(jx, jy, innerR, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 1.25;
            ctx.stroke();
            ctx.restore();
        });
    }
    ctx.restore();
}

// Mỗi khung hình: chỉ chỉnh ngón khi máy chưa thấy đúng chữ cần làm (thấy đúng rồi thì im),
// tô ngón lệch lên canvas, trả danh sách ngón lệch (đã làm mượt) để hiện câu gợi ý.
export function coachFrame(smoother, canvas, results, features, { target, label, dataset, preferredHand = 'right' }) {
    const raw = target && label !== target ? coachFingers(features, target, dataset, preferredHand) : null;
    const off = smoother.update(raw, target) ?? [];
    drawFingerHints(canvas, results, off.map(f => f.id), preferredHand);
    return off;
}
