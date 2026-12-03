// Logic dùng chung cho SignCanvas (ghi mẫu), SignPredictor và PracticePage (nhận diện).
// Mọi chỗ PHẢI dùng chung hàm này, nếu không vector ghi mẫu và vector nhận diện sẽ lệch nhau.

export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
export const CONTROL_LABELS = ['space', 'delete', 'idle'];

const POINTS_PER_HAND = 21;
const HAND_LENGTH = POINTS_PER_HAND * 3;      // 63
export const FEATURE_LENGTH = HAND_LENGTH * 2; // 126 — khớp với backend

export const KNN_K = 4;
export const DIST_THRESHOLD = 0.35;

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

function euclidean(a, b) {
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
        const d = a[i] - (b[i] ?? 0);
        sum += d * d;
    }
    return Math.sqrt(sum);
}

// Trả về { label, distance }. label = null nếu không có tay hoặc mẫu gần nhất quá xa.
export function knnPredict(features, dataset, k = KNN_K, threshold = DIST_THRESHOLD) {
    if (!dataset?.length || features.every(v => v === 0)) {
        return { label: null, distance: null };
    }

    const nearest = dataset
        .map(sample => ({ label: sample.label, dist: euclidean(features, sample.features) }))
        .sort((a, b) => a.dist - b.dist)
        .slice(0, k);

    // Bỏ phiếu; hoà phiếu thì chọn nhãn có tổng khoảng cách nhỏ hơn
    const votes = {};
    nearest.forEach(n => {
        const v = votes[n.label] ?? (votes[n.label] = { count: 0, dist: 0 });
        v.count += 1;
        v.dist += n.dist;
    });
    const [bestLabel] = Object.entries(votes).sort(
        ([, a], [, b]) => b.count - a.count || a.dist - b.dist
    )[0];

    const distance = nearest[0].dist;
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
