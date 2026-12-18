// Logic dùng chung cho SignCanvas (ghi mẫu), SignPredictor và PracticePage (nhận diện).
// Mọi chỗ PHẢI dùng chung hàm này, nếu không vector ghi mẫu và vector nhận diện sẽ lệch nhau.

export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
export const CONTROL_LABELS = ['space', 'delete', 'idle'];

const POINTS_PER_HAND = 21;
const HAND_LENGTH = POINTS_PER_HAND * 3;      // 63
export const FEATURE_LENGTH = HAND_LENGTH * 2; // 126 — khớp với backend

export const KNN_K = 4;
// Ngưỡng trên đặc trưng đẳng hướng chuẩn hoá Procrustes RMS (chống co ngắn lòng bàn tay ở chữ cúi P, Q),
// hiệu chỉnh từ LOO trên bộ mẫu sạch 1298 mẫu (p95 = 0.44, p99 = 0.68, LOO = 99.54%, P = 100%, lọc OOD ~95%).
export const DIST_THRESHOLD = 1.25;
// Bộ mẫu được nhân thêm bản xoay để chịu cổ tay nghiêng; không xoay tới mức H/U, K/P, G/Q lẫn nhau
export const AUG_ANGLES = [-20, -10, 10, 20];

const DEFAULT_HAND_COLORS = { left: '#E9B23A', right: '#2DD4BF', lineWidth: 3, radius: 3 };

export function hasHands(results) {
    return (results?.multiHandLandmarks?.length ?? 0) > 0;
}

// Bộ mẫu được ghi trên webcam laptop khung ngang 16:9 (1280×720). MediaPipe chia x cho
// chiều rộng và y cho chiều cao khung hình, nên cùng một bàn tay trên khung dọc (điện thoại)
// hay khung 4:3 sẽ ra số khác. Hàm này trả hệ số quy đổi về đúng hệ đơn vị của bộ mẫu:
// lấy cạnh ngắn làm thước (như 720 của 1280×720), x/z theo cạnh dài 16:9 của thước đó.
// Khung 16:9 ngang → hệ số (1, 1): không thay đổi gì trên laptop.
const REF_LONG_OVER_SHORT = 16 / 9;

export function aspectScale(width, height) {
    if (!width || !height) return { sx: 1, sy: 1 };
    const short = Math.min(width, height);
    return {
        sx: (width / short) / REF_LONG_OVER_SHORT,
        sy: height / short,
    };
}

// Stable identity independent of detection order; never guess missing/duplicate labels.
export function recordingSlot(results) {
    const hands = results?.multiHandLandmarks ?? [];
    if (!hands.length || hands.length > 2) return null;
    const labels = hands.map((_, i) => results.multiHandedness?.[i]?.label);
    if (labels.some(l => l !== 'Left' && l !== 'Right') || new Set(labels).size !== labels.length) return null;
    return labels.sort().join('+');
}

// Append only to an uninterrupted sequence from the same stream and physical hand slots.
export function collectRecordingFrame(buffer, results, stream) {
    const slot = recordingSlot(results);
    if (buffer.slot !== slot || buffer.stream !== stream) {
        buffer.frames.length = 0;
        buffer.slot = slot;
        buffer.stream = stream;
    }
    if (slot && stream) buffer.frames.push(extractFeatures(results));
    return buffer.frames;
}

function frameSize(results) {
    const img = results?.image;
    return {
        w: img?.width || img?.videoWidth || 0,
        h: img?.height || img?.videoHeight || 0,
    };
}

// Độ lớn lòng bàn tay (cổ tay → gốc ngón giữa) trong đơn vị vuông đẳng hướng.
function handSpan(lm, w, h) {
    if (!lm || lm.length < 10 || !lm[0] || !lm[9]) return 0;
    const { sx, sy } = aspectScale(w, h);
    return Math.hypot((lm[9].x - lm[0].x) * sx * REF_LONG_OVER_SHORT, (lm[9].y - lm[0].y) * sy);
}

function pickBestHandIndex(indices, hands, w, h) {
    let best = indices[0];
    let bestSpan = handSpan(hands[best], w, h);
    let bestY = hands[best]?.[0]?.y ?? Infinity;
    for (let n = 1; n < indices.length; n++) {
        const i = indices[n];
        const span = handSpan(hands[i], w, h);
        const y = hands[i]?.[0]?.y ?? Infinity;
        if (span > bestSpan + 1e-9 || (Math.abs(span - bestSpan) <= 1e-9 && y < bestY)) {
            best = i;
            bestSpan = span;
            bestY = y;
        }
    }
    return best;
}

// Chọn tay chính trong kết quả MediaPipe theo tay thuận ('right' | 'left').
// MediaPipe gán nhãn trên ảnh chưa lật gương: tay phải thật → 'Left', tay trái thật → 'Right'.
// Khi trùng nhãn, luôn chọn bàn tay lớn hơn (palm span lớn hơn) / cao hơn thay vì ghi đè ngầm.
export function selectPrimaryHand(results, preferredHand = 'right') {
    const hands = results?.multiHandLandmarks ?? [];
    if (!hands.length) return -1;
    if (hands.length === 1) return 0;
    const { w, h } = frameSize(results);
    const desired = preferredHand === 'left' ? 'Right' : 'Left';
    const matching = [];
    for (let i = 0; i < hands.length; i++) {
        if (results.multiHandedness?.[i]?.label === desired) matching.push(i);
    }
    const candidates = matching.length ? matching : hands.map((_, i) => i);
    return pickBestHandIndex(candidates, hands, w, h);
}

// Vector 126 số: [tay trái (63) | tay phải (63)], toạ độ tính tương đối với cổ tay,
// đã quy đổi tỉ lệ khung hình (xem aspectScale).
// MediaPipe gán nhãn "Left"/"Right" theo ảnh chưa lật gương, nên phải đảo lại.
export function extractFeatures(results, options = {}) {
    const { preferredHand = 'right', allHands = false } = options ?? {};
    let leftFeat = new Array(HAND_LENGTH).fill(0);
    let rightFeat = new Array(HAND_LENGTH).fill(0);
    const hands = results?.multiHandLandmarks ?? [];
    if (!hands.length) return [...leftFeat, ...rightFeat];

    const { w, h } = frameSize(results);
    const { sx, sy } = aspectScale(w, h);
    const toVec = lm => {
        const wrist = lm[0];
        return lm.flatMap(p => [(p.x - wrist.x) * sx, (p.y - wrist.y) * sy, (p.z - wrist.z) * sx]);
    };

    if (!allHands) {
        const idx = selectPrimaryHand(results, preferredHand);
        if (idx >= 0 && hands[idx]?.length) {
            const handedness = results.multiHandedness?.[idx]?.label;
            const norm = toVec(hands[idx]);
            if (handedness === 'Left') rightFeat = norm;
            else leftFeat = norm;
        }
        return [...leftFeat, ...rightFeat];
    }

    const leftIndices = [];
    const rightIndices = [];
    for (let i = 0; i < hands.length; i++) {
        if (!hands[i]?.length) continue;
        const handedness = results.multiHandedness?.[i]?.label;
        if (handedness === 'Left') rightIndices.push(i);
        else leftIndices.push(i);
    }
    if (leftIndices.length) leftFeat = toVec(hands[pickBestHandIndex(leftIndices, hands, w, h)]);
    if (rightIndices.length) rightFeat = toVec(hands[pickBestHandIndex(rightIndices, hands, w, h)]);
    return [...leftFeat, ...rightFeat];
}

// Một tay (63 số) → 42 số đẳng hướng: bỏ z (nhiễu), nhân x với tỉ lệ 16/9 để về đơn vị vuông,
// chia cho bán kính RMS của cả 21 điểm mốc (chuẩn hoá Procrustes) để không bị phình to khi lòng bàn tay
// cúi về phía camera như chữ P và Q, và lật tay trái về tay phải.
function normHand(h, mirror) {
    if (!h.some(v => v !== 0)) return new Array(42).fill(0);
    const sx = REF_LONG_OVER_SHORT;
    const sign = mirror ? -sx : sx;
    let sumSq = 0;
    for (let k = 0; k < POINTS_PER_HAND; k++) {
        const x = h[3 * k] * sign;
        const y = h[3 * k + 1];
        sumSq += x * x + y * y;
    }
    const size = Math.sqrt(sumSq / POINTS_PER_HAND) || 1;
    const out = [];
    for (let k = 0; k < POINTS_PER_HAND; k++) {
        out.push((h[3 * k] * sign) / size, h[3 * k + 1] / size);
    }
    return out;
}

// Vector 126 số thô (extractFeatures / bộ mẫu) → 84 số: [tay chính | tay phụ], đã chuẩn hoá.
// Ưu tiên tay theo preferredHand ('right' mặc định, hoặc 'left' cho người thuận tay trái);
// nếu chỉ có 1 tay thì luôn dùng tay đó (lật tay trái về hướng tay phải).
export function normalizeFeatures(raw, preferredHand = 'right') {
    const left = raw.slice(0, HAND_LENGTH), right = raw.slice(HAND_LENGTH);
    const hasL = left.some(v => v !== 0), hasR = right.some(v => v !== 0);
    const a = normHand(left, true), b = normHand(right, false);
    if (preferredHand === 'left') {
        return hasL ? [...a, ...(hasR ? b : new Array(42).fill(0))] : [...b, ...new Array(42).fill(0)];
    }
    return hasR ? [...b, ...(hasL ? a : new Array(42).fill(0))] : [...a, ...new Array(42).fill(0)];
}

// Chuyển khoảng cách kNN thành điểm khớp 0..100 thân thiện cho giao diện.
export function confidenceFromDistance(distance, threshold = DIST_THRESHOLD) {
    if (!Number.isFinite(distance) || distance < 0 || !Number.isFinite(threshold) || threshold <= 0) return 0;
    if (distance >= threshold) return 0;
    return Math.max(0, Math.min(100, Math.round((1 - distance / threshold) * 100)));
}

// Xoay vector thô quanh cổ tay trong mặt phẳng ảnh
export function rotateFeatures(f, deg) {
    const r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), out = [...f];
    for (let i = 0; i < f.length; i += 3) {
        // Raw x uses reference width, raw y reference height. Rotate in square units.
        out[i] = f[i] * c - f[i + 1] * s / REF_LONG_OVER_SHORT;
        out[i + 1] = f[i] * s * REF_LONG_OVER_SHORT + f[i + 1] * c;
    }
    return out;
}

// Chuẩn hoá + nhân bản xoay một lần cho mỗi bộ mẫu (nhớ theo tham chiếu mảng).
// Nhóm theo từng mẫu gốc để 1 mẫu nhiễu xoay 5 góc không thể chiếm hết k phiếu.
const prepared = new WeakMap();
function prepare(dataset) {
    let p = prepared.get(dataset);
    if (!p) {
        const angles = [0, ...AUG_ANGLES];
        p = dataset.map((s, sampleIndex) => ({
            sampleIndex,
            label: s.label,
            variants: angles.map(a => normalizeFeatures(a ? rotateFeatures(s.features, a) : s.features)),
        }));
        prepared.set(dataset, p);
    }
    return p;
}

// Trả về { label, distance }. label = null nếu không có tay hoặc mẫu gần nhất quá xa.
// dataset là bộ mẫu thô ({label, features[126]}), được chuẩn hoá bên trong.
export function knnPredict(features, dataset, k = KNN_K, threshold = DIST_THRESHOLD, preferredHand = 'right') {
    if (!dataset?.length || features.every(v => v === 0)) {
        return { label: null, distance: null };
    }

    // Mỗi mẫu gốc chỉ được đóng góp tối đa 1 phiếu (ở góc xoay gần nhất)
    const q = normalizeFeatures(features, preferredHand);
    const nearest = [];
    for (const s of prepare(dataset)) {
        let minDist = Infinity;
        for (const f of s.variants) {
            let sum = 0;
            for (let i = 0; i < q.length; i++) { const d = q[i] - f[i]; sum += d * d; }
            if (sum < minDist) minDist = sum;
        }
        if (nearest.length < k || minDist < nearest[nearest.length - 1].dist) {
            nearest.push({ label: s.label, dist: minDist });
            nearest.sort((a, b) => a.dist - b.dist);
            if (nearest.length > k) nearest.pop();
        }
    }
    nearest.forEach(n => { n.dist = Math.sqrt(n.dist); });

    // Bỏ phiếu; hoà phiếu thì chọn nhãn có tổng khoảng cách nhỏ hơn
    const votes = new Map();
    nearest.forEach(n => {
        if (!votes.has(n.label)) votes.set(n.label, { count: 0, dist: 0, nearest: n.dist });
        const v = votes.get(n.label);
        v.count += 1;
        v.dist += n.dist;
    });
    const [bestLabel] = [...votes].sort(
        ([, a], [, b]) => b.count - a.count || a.dist - b.dist
    )[0];

    const distance = votes.get(bestLabel).nearest;
    return { label: distance <= threshold ? bestLabel : null, distance };
}

// Vẽ frame camera (lật gương) và khung xương bàn tay lên canvas
export function drawHands(canvas, results, colors = DEFAULT_HAND_COLORS) {
    const style = { ...DEFAULT_HAND_COLORS, ...(colors || {}) };
    // Canvas theo đúng tỉ lệ khung camera (dọc trên điện thoại) để hình không bị méo;
    // CSS object-fit: cover lo phần khớp vào khay.
    const { w, h } = frameSize(results);
    if (w && h && (canvas.width !== w || canvas.height !== h)) {
        canvas.width = w;
        canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;

    ctx.save();
    ctx.clearRect(0, 0, W, H);
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(results.image, 0, 0, W, H);
    ctx.restore();

    results.multiHandLandmarks?.forEach((lm, i) => {
        const flipped = lm.map(p => ({ ...p, x: 1 - p.x }));
        const color = results.multiHandedness?.[i]?.label === 'Left' ? style.left : style.right;
        window.drawConnectors?.(ctx, flipped, window.HAND_CONNECTIONS, { color, lineWidth: style.lineWidth });
        window.drawLandmarks?.(ctx, flipped, { color: '#ffffff', radius: style.radius });
    });
}

export function isValidSample(s) {
    return Boolean(
        s &&
        typeof s.label === 'string' &&
        s.label.trim() !== '' &&
        Array.isArray(s.features) &&
        s.features.length === FEATURE_LENGTH &&
        s.features.every(v => typeof v === 'number' && Number.isFinite(v)) &&
        s.features.some(v => v !== 0)
    );
}
