// Logic dùng chung cho SignCanvas (ghi mẫu), SignPredictor và PracticePage (nhận diện).
// Mọi chỗ PHẢI dùng chung hàm này, nếu không vector ghi mẫu và vector nhận diện sẽ lệch nhau.

export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
export const CONTROL_LABELS = ['space', 'delete', 'idle'];

const POINTS_PER_HAND = 21;
const HAND_LENGTH = POINTS_PER_HAND * 3;      // 63
export const FEATURE_LENGTH = HAND_LENGTH * 2; // 126 — khớp với backend

export const KNN_K = 4;
// Ngưỡng trên đặc trưng đã chuẩn hoá (đơn vị: cỡ bàn tay) = phân vị 97% khoảng cách tới
// mẫu cùng nhãn gần nhất trên bộ mẫu 1303 mẫu; đổi bộ mẫu lớn thì đo lại.
export const DIST_THRESHOLD = 2.05;
// Bộ mẫu được nhân thêm bản xoay để chịu cổ tay nghiêng; không xoay tới mức H/U, K/P, G/Q lẫn nhau
const AUG_ANGLES = [-20, -10, 10, 20];

export function hasHands(results) {
    return (results.multiHandLandmarks?.length ?? 0) > 0;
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
    const hands = results.multiHandLandmarks ?? [];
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
    const img = results.image;
    return {
        w: img?.width || img?.videoWidth || 0,
        h: img?.height || img?.videoHeight || 0,
    };
}

// Vector 126 số: [tay trái (63) | tay phải (63)], toạ độ tính tương đối với cổ tay,
// đã quy đổi tỉ lệ khung hình (xem aspectScale).
// MediaPipe gán nhãn "Left"/"Right" theo ảnh chưa lật gương, nên phải đảo lại.
export function extractFeatures(results) {
    let leftFeat = new Array(HAND_LENGTH).fill(0);
    let rightFeat = new Array(HAND_LENGTH).fill(0);
    const { w, h } = frameSize(results);
    const { sx, sy } = aspectScale(w, h);

    results.multiHandLandmarks?.forEach((lm, i) => {
        const handedness = results.multiHandedness?.[i]?.label;
        const wrist = lm[0];
        const norm = lm.flatMap(p => [(p.x - wrist.x) * sx, (p.y - wrist.y) * sy, (p.z - wrist.z) * sx]);
        if (handedness === 'Left') rightFeat = norm;
        else leftFeat = norm;
    });

    return [...leftFeat, ...rightFeat];
}

// Một tay (63 số) → 42 số: bỏ z (nhiễu), chia cho cỡ bàn tay (cổ tay → gốc ngón giữa)
// để tay gần/xa camera như nhau, và lật tay trái về hướng tay phải.
function normHand(h, mirror) {
    if (!h.some(v => v !== 0)) return new Array(42).fill(0);
    const size = Math.hypot(h[27], h[28]) || 1;   // landmark 9 = gốc ngón giữa
    const out = [];
    for (let k = 0; k < POINTS_PER_HAND; k++) out.push((mirror ? -h[3 * k] : h[3 * k]) / size, h[3 * k + 1] / size);
    return out;
}

// Vector 126 số thô (extractFeatures / bộ mẫu) → 84 số: [tay chính | tay phụ], đã chuẩn hoá.
// Tay chính = tay ở ô "tay phải" nếu có, không thì tay còn lại (đã lật) — nên dùng tay nào cũng được.
export function normalizeFeatures(f) {
    const left = f.slice(0, HAND_LENGTH), right = f.slice(HAND_LENGTH);
    const hasL = left.some(v => v !== 0), hasR = right.some(v => v !== 0);
    const a = normHand(left, true), b = normHand(right, false);
    return hasR ? [...b, ...(hasL ? a : new Array(42).fill(0))] : [...a, ...new Array(42).fill(0)];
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

// Chuẩn hoá + nhân bản xoay một lần cho mỗi bộ mẫu (nhớ theo tham chiếu mảng)
const prepared = new WeakMap();
function prepare(dataset) {
    let p = prepared.get(dataset);
    if (!p) {
        p = dataset.flatMap(s => [0, ...AUG_ANGLES].map(a => ({
            label: s.label,
            f: normalizeFeatures(a ? rotateFeatures(s.features, a) : s.features),
        })));
        prepared.set(dataset, p);
    }
    return p;
}

// Trả về { label, distance }. label = null nếu không có tay hoặc mẫu gần nhất quá xa.
// dataset là bộ mẫu thô ({label, features[126]}), được chuẩn hoá bên trong.
export function knnPredict(features, dataset, k = KNN_K, threshold = DIST_THRESHOLD) {
    if (!dataset?.length || features.every(v => v === 0)) {
        return { label: null, distance: null };
    }

    // Giữ k láng giềng gần nhất bằng cách chèn, không sắp xếp cả bộ mẫu mỗi khung hình
    const q = normalizeFeatures(features);
    const nearest = [];
    for (const s of prepare(dataset)) {
        let sum = 0;
        for (let i = 0; i < q.length; i++) { const d = q[i] - s.f[i]; sum += d * d; }
        if (nearest.length < k || sum < nearest[nearest.length - 1].dist) {
            nearest.push({ label: s.label, dist: sum });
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
export function drawHands(canvas, results, colors) {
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
        const color = results.multiHandedness?.[i]?.label === 'Left' ? colors.left : colors.right;
        window.drawConnectors(ctx, flipped, window.HAND_CONNECTIONS, { color, lineWidth: colors.lineWidth ?? 3 });
        window.drawLandmarks(ctx, flipped, { color: '#ffffff', radius: colors.radius ?? 3 });
    });
}

export function isValidSample(s) {
    return (
        s &&
        typeof s.label === 'string' &&
        s.label.trim() !== '' &&
        Array.isArray(s.features) &&
        s.features.length === FEATURE_LENGTH &&
        s.features.every(v => typeof v === 'number' && Number.isFinite(v))
    );
}
