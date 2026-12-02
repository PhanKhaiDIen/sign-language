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

// Vector 126 số: [tay trái (63) | tay phải (63)], toạ độ tính tương đối với cổ tay.
// MediaPipe gán nhãn "Left"/"Right" theo ảnh chưa lật gương, nên phải đảo lại.
export function extractFeatures(results) {
    let leftFeat = new Array(HAND_LENGTH).fill(0);
    let rightFeat = new Array(HAND_LENGTH).fill(0);

    results.multiHandLandmarks?.forEach((lm, i) => {
        const handedness = results.multiHandedness?.[i]?.label;
        const wrist = lm[0];
        const norm = lm.flatMap(p => [p.x - wrist.x, p.y - wrist.y, p.z - wrist.z]);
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
