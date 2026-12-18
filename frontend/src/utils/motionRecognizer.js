// Nhận diện 2 chữ cái có chuyển động trong ASL: J (ngón út móc xuống-lên) và Z (ngón trỏ vẽ chữ Z).
// Chạy hoàn toàn trên trình duyệt dựa trên 21 điểm mốc MediaPipe (không cần GPU/server).
import { aspectScale, selectPrimaryHand } from './handFeatures.js';

const REF_LONG_OVER_SHORT = 16 / 9;
const RESAMPLE_N = 24;
const MAX_WINDOW_MS = 2100;
const MAX_FRAMES = 70;
const COOLDOWN_MS = 1100;
const EMA_ALPHA = 0.65;
const MAX_POSE_GAP = 3; // Chịu tối đa 3 frame mờ khi vung tay nhanh

function frameSize(results) {
  const img = results?.image;
  return {
    w: img?.width || img?.videoWidth || 0,
    h: img?.height || img?.videoHeight || 0,
  };
}

function isoPoint(p, sx, sy) {
  return {
    x: (1 - p.x) * sx * REF_LONG_OVER_SHORT,
    y: p.y * sy,
  };
}

function dist2(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// Đo độ duỗi của một ngón tay trên ảnh đẳng hướng, bất biến theo cỡ bàn tay và góc nghiêng.
function fingerMetrics(lm, mcp, pip, tip, sx, sy, palm) {
  const wrist = isoPoint(lm[0], sx, sy);
  const pMcp = isoPoint(lm[mcp], sx, sy);
  const pPip = isoPoint(lm[pip], sx, sy);
  const pTip = isoPoint(lm[tip], sx, sy);
  const seg1 = dist2(pMcp, pPip);
  const seg2 = dist2(pPip, pTip);
  const chord = dist2(pMcp, pTip);
  const straightness = (seg1 + seg2) > 1e-6 ? chord / (seg1 + seg2) : 0;
  const tipWrist = dist2(wrist, pTip) / palm;
  const pipWrist = dist2(wrist, pPip) / palm;
  const mcpWrist = dist2(wrist, pMcp) / palm;
  const chordPalm = chord / palm;
  return { straightness, tipWrist, pipWrist, mcpWrist, chordPalm };
}

function isExtended(m) {
  return m.straightness >= 0.78 && m.tipWrist > m.pipWrist * 1.04 && m.chordPalm >= 0.42;
}

function isCurled(m) {
  // Ngón gập có đầu ngón kéo về phía lòng bàn tay hoặc gập gãy rõ ở khớp PIP
  return m.tipWrist <= m.pipWrist * 1.12 || m.chordPalm < 0.62 || m.straightness < 0.72;
}

// Kiểm tra dáng tay chữ J (dáng I: chỉ giơ ngón út, 3 ngón trỏ/giữa/áp út gập)
export function isJHandshape(lm, w = 1280, h = 720) {
  if (!lm || lm.length < 21) return false;
  const { sx, sy } = aspectScale(w, h);
  const palm = dist2(isoPoint(lm[0], sx, sy), isoPoint(lm[9], sx, sy));
  if (palm < 0.035) return false;

  const index = fingerMetrics(lm, 5, 6, 8, sx, sy, palm);
  const middle = fingerMetrics(lm, 9, 10, 12, sx, sy, palm);
  const ring = fingerMetrics(lm, 13, 14, 16, sx, sy, palm);
  const pinky = fingerMetrics(lm, 17, 18, 20, sx, sy, palm);

  return isExtended(pinky) && isCurled(index) && isCurled(middle) && isCurled(ring);
}

// Kiểm tra dáng tay chữ Z (dáng chỉ ngón trỏ: giơ ngón trỏ, 3 ngón giữa/áp út/út gập)
export function isZHandshape(lm, w = 1280, h = 720) {
  if (!lm || lm.length < 21) return false;
  const { sx, sy } = aspectScale(w, h);
  const palm = dist2(isoPoint(lm[0], sx, sy), isoPoint(lm[9], sx, sy));
  if (palm < 0.035) return false;

  const index = fingerMetrics(lm, 5, 6, 8, sx, sy, palm);
  const middle = fingerMetrics(lm, 9, 10, 12, sx, sy, palm);
  const ring = fingerMetrics(lm, 13, 14, 16, sx, sy, palm);
  const pinky = fingerMetrics(lm, 17, 18, 20, sx, sy, palm);

  return isExtended(index) && isCurled(middle) && isCurled(ring) && isCurled(pinky);
}

function pathLength(pts) {
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += dist2(pts[i - 1], pts[i]);
  return len;
}

function resample(pts, n = RESAMPLE_N) {
  if (pts.length === 0) return [];
  if (pts.length === 1) return Array.from({ length: n }, () => ({ ...pts[0] }));
  const total = pathLength(pts);
  if (total < 1e-6) return Array.from({ length: n }, () => ({ ...pts[0] }));
  const step = total / (n - 1);
  const out = [{ ...pts[0] }];
  let acc = 0;
  let prev = { ...pts[0] };
  let i = 1;
  while (i < pts.length && out.length < n) {
    const cur = pts[i];
    const d = dist2(prev, cur);
    if (acc + d >= step) {
      const ratio = d > 1e-9 ? (step - acc) / d : 0;
      const np = { x: prev.x + ratio * (cur.x - prev.x), y: prev.y + ratio * (cur.y - prev.y) };
      out.push(np);
      prev = np;
      acc = 0;
    } else {
      acc += d;
      prev = cur;
      i += 1;
    }
  }
  while (out.length < n) out.push({ ...pts[pts.length - 1] });
  return out;
}

function bounds(pts) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY };
}

function normalizePath(pts) {
  const b = bounds(pts);
  const scale = Math.max(b.w, b.h, 1e-6);
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  return pts.map(p => ({ x: (p.x - cx) / scale, y: (p.y - cy) / scale }));
}

function meanPathDistance(a, b) {
  let sum = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) sum += dist2(a[i], b[i]);
  return sum / n;
}

function buildJTemplates() {
  // Hỗ trợ cả nét móc hẹp và móc rộng, theo cả 2 chiều móc trái/phải (tay phải & tay trái)
  const make = (hookDir, hookWidth) => {
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      pts.push({ x: 0, y: i * 0.1 });
    }
    for (let i = 1; i <= 10; i++) {
      const angle = (Math.PI * i) / 10;
      pts.push({
        x: hookDir * hookWidth * (1 - Math.cos(angle)),
        y: 1.0 + 0.22 * Math.sin(angle) - 0.36 * (i / 10),
      });
    }
    return normalizePath(resample(pts, RESAMPLE_N));
  };
  return [make(-1, 0.34), make(1, 0.34), make(-1, 0.52), make(1, 0.52)];
}

function buildZTemplates() {
  const make = (dir, widthRatio) => {
    const x0 = dir > 0 ? 0 : widthRatio;
    const x1 = dir > 0 ? widthRatio : 0;
    const pts = [
      { x: x0, y: 0 },
      { x: x1, y: 0 },
      { x: x0, y: 1 },
      { x: x1, y: 1 },
    ];
    return normalizePath(resample(pts, RESAMPLE_N));
  };
  return [make(1, 1.0), make(-1, 1.0), make(1, 1.45), make(-1, 1.45), make(1, 0.72), make(-1, 0.72)];
}

const J_TEMPLATES = buildJTemplates();
const Z_TEMPLATES = buildZTemplates();

// Đánh giá 1 đoạn quỹ đạo (đã quy về đơn vị cỡ lòng bàn tay) xem có phải chữ J không.
export function matchJPath(pts) {
  if (pts.length < 6) return null;
  const len = pathLength(pts);
  const b = bounds(pts);
  if (len < 0.72 || b.h < 0.42 || b.w < 0.22) return null;
  if (b.w > b.h * 2.2) return null;

  const sampled = resample(pts, RESAMPLE_N);
  // Tìm điểm thấp nhất (y lớn nhất vì trục y hướng xuống)
  let bottomIdx = 0;
  for (let i = 1; i < sampled.length; i++) {
    if (sampled[i].y > sampled[bottomIdx].y) bottomIdx = i;
  }
  if (bottomIdx < 9 || bottomIdx > 21) return null;

  const drop = sampled[bottomIdx].y - sampled[0].y;
  const hookRise = sampled[bottomIdx].y - sampled[sampled.length - 1].y;
  if (drop < 0.38 || hookRise < Math.max(0.08, b.h * 0.14)) return null;
  // Điểm kết thúc vẫn phải thấp hơn điểm bắt đầu (không phải vòng tròn khép kín đi lên tận đỉnh)
  if (sampled[sampled.length - 1].y - sampled[0].y < b.h * 0.12) return null;

  // Đoạn đầu đi xuống rõ rệt, đoạn sau móc sang một bên (không đảo chiều zigzag như Z)
  const hookDx = sampled[sampled.length - 1].x - sampled[0].x;
  if (Math.abs(hookDx) < 0.18) return null;
  const downDx = Math.abs(sampled[Math.floor(bottomIdx * 0.6)].x - sampled[0].x);
  if (downDx > drop * 1.15) return null;

  const norm = normalizePath(sampled);
  const dist = Math.min(...J_TEMPLATES.map(tpl => meanPathDistance(norm, tpl)));
  if (dist > 0.25) return null;

  const confidence = Math.round(Math.max(65, Math.min(100, 100 - (dist / 0.25) * 35)));
  return { label: 'J', distance: dist, confidence };
}

// Đánh giá 1 đoạn quỹ đạo (đơn vị cỡ lòng bàn tay) xem có phải chữ Z không.
export function matchZPath(pts) {
  if (pts.length < 9) return null;
  const len = pathLength(pts);
  const b = bounds(pts);
  if (len < 1.25 || b.w < 0.42 || b.h < 0.40) return null;
  const aspect = b.w / b.h;
  if (aspect < 0.35 || aspect > 3.0) return null;

  const sampled = resample(pts, RESAMPLE_N);
  let validCorner = false;
  // Tìm 2 đỉnh ngoặt (c1, c2) tạo thành 3 nét: ngang -> chéo xuống ngược lại -> ngang cùng chiều nét 1
  for (let c1 = 4; c1 <= 11 && !validCorner; c1++) {
    for (let c2 = c1 + 4; c2 <= 20; c2++) {
      const p0 = sampled[0];
      const p1 = sampled[c1];
      const p2 = sampled[c2];
      const p3 = sampled[sampled.length - 1];

      const dx1 = p1.x - p0.x, dy1 = p1.y - p0.y;
      const dx2 = p2.x - p1.x, dy2 = p2.y - p1.y;
      const dx3 = p3.x - p2.x, dy3 = p3.y - p2.y;

      const dir = Math.sign(dx1);
      if (dir === 0) continue;
      if (Math.abs(dx1) < 0.28 || Math.abs(dx1) < Math.abs(dy1) * 1.25) continue;
      if (dy2 < 0.32 || Math.sign(dx2) !== -dir || Math.abs(dx2) < 0.24) continue;
      if (Math.sign(dx3) !== dir || Math.abs(dx3) < 0.26 || Math.abs(dx3) < Math.abs(dy3) * 1.15) continue;

      validCorner = true;
      break;
    }
  }
  if (!validCorner) return null;

  const norm = normalizePath(sampled);
  const dist = Math.min(...Z_TEMPLATES.map(tpl => meanPathDistance(norm, tpl)));
  if (dist > 0.24) return null;

  const confidence = Math.round(Math.max(65, Math.min(100, 100 - (dist / 0.24) * 35)));
  return { label: 'Z', distance: dist, confidence };
}

function median(values) {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] || 1;
}

// Trích chuỗi khung hình liên tiếp gần nhất có đúng dáng tay (chịu tối đa MAX_POSE_GAP khung hình rớt)
function extractPoseRun(buffer, poseKey, xKey, yKey, minMs) {
  if (!buffer.length) return null;
  let gaps = 0;
  let start = buffer.length;
  for (let i = buffer.length - 1; i >= 0; i--) {
    if (buffer[i][poseKey]) {
      start = i;
      gaps = 0;
    } else {
      gaps += 1;
      if (gaps > MAX_POSE_GAP) break;
    }
  }
  if (start >= buffer.length) return null;
  const slice = buffer.slice(start).filter(f => f[poseKey]);
  if (slice.length < 4) return null;
  const spanMs = slice[slice.length - 1].t - slice[0].t;
  if (spanMs < minMs) return { slice, spanMs, ready: false };
  const palm = median(slice.map(f => f.palm));
  const pts = slice.map(f => ({ x: f[xKey] / palm, y: f[yKey] / palm }));
  return { slice, pts, spanMs, palm, ready: true };
}

// Kiểm tra nhiều cửa sổ con kết thúc ở khung hình mới nhất để bắt kịp ngay khi nét vẽ vừa hoàn tất
function matchBestSubwindow(slice, xKey, yKey, matcher, minCount, minMs) {
  if (!slice || slice.length < minCount) return null;
  const endT = slice[slice.length - 1].t;
  const palm = median(slice.map(f => f.palm));
  const allPts = slice.map(f => ({ x: f[xKey] / palm, y: f[yKey] / palm }));
  let best = null;
  for (let start = 0; start <= slice.length - minCount; start++) {
    const dur = endT - slice[start].t;
    if (dur < minMs || dur > MAX_WINDOW_MS) continue;
    const hit = matcher(allPts.slice(start));
    if (hit && (!best || hit.distance < best.distance)) best = hit;
  }
  return best;
}

// Bộ theo dõi chuyển động J/Z dùng trong SignPredictor, PracticePage và LessonPage.
export function createMotionTracker() {
  let buffer = [];
  let lastJ = null;
  let lastZ = null;
  let cooldownUntil = 0;

  function reset() {
    buffer = [];
    lastJ = null;
    lastZ = null;
  }

  function update(results, { preferredHand = 'right', target = null, now = performance.now() } = {}) {
    const idx = selectPrimaryHand(results, preferredHand);
    if (idx < 0) {
      reset();
      return { label: null, confidence: 0, progress: 0, trail: [], activeLetter: null };
    }

    const lm = results.multiHandLandmarks[idx];
    const { w, h } = frameSize(results);
    const { sx, sy } = aspectScale(w, h);
    const palm = dist2(isoPoint(lm[0], sx, sy), isoPoint(lm[9], sx, sy));
    if (palm < 0.035) {
      return { label: null, confidence: 0, progress: 0, trail: [], activeLetter: null };
    }

    const jRaw = isoPoint(lm[20], sx, sy);
    const zRaw = isoPoint(lm[8], sx, sy);
    const jPt = lastJ ? { x: EMA_ALPHA * jRaw.x + (1 - EMA_ALPHA) * lastJ.x, y: EMA_ALPHA * jRaw.y + (1 - EMA_ALPHA) * lastJ.y } : jRaw;
    const zPt = lastZ ? { x: EMA_ALPHA * zRaw.x + (1 - EMA_ALPHA) * lastZ.x, y: EMA_ALPHA * zRaw.y + (1 - EMA_ALPHA) * lastZ.y } : zRaw;
    lastJ = jPt;
    lastZ = zPt;

    const jPose = isJHandshape(lm, w, h);
    const zPose = isZHandshape(lm, w, h);

    buffer.push({
      t: now,
      palm,
      jPose,
      zPose,
      jX: jPt.x,
      jY: jPt.y,
      zX: zPt.x,
      zY: zPt.y,
      // Tọa độ gương [0..1] để vẽ vệt sáng trực tiếp lên canvas
      cjX: 1 - lm[20].x,
      cjY: lm[20].y,
      czX: 1 - lm[8].x,
      czY: lm[8].y,
    });

    while (buffer.length > MAX_FRAMES || (buffer.length > 1 && now - buffer[0].t > MAX_WINDOW_MS)) {
      buffer.shift();
    }

    const checkJ = !target || target === 'J';
    const checkZ = !target || target === 'Z';

    const jRun = checkJ ? extractPoseRun(buffer, 'jPose', 'jX', 'jY', 220) : null;
    const zRun = checkZ ? extractPoseRun(buffer, 'zPose', 'zX', 'zY', 300) : null;

    // Chọn vệt vẽ hiển thị trên camera
    let activeLetter = null;
    let trail = [];
    let progress = 0;

    if (target === 'J' && jRun) {
      activeLetter = 'J';
      trail = jRun.slice.map(f => ({ x: f.cjX, y: f.cjY }));
      progress = jRun.pts ? Math.min(0.92, pathLength(jRun.pts) / 1.15) : 0.1;
    } else if (target === 'Z' && zRun) {
      activeLetter = 'Z';
      trail = zRun.slice.map(f => ({ x: f.czX, y: f.czY }));
      progress = zRun.pts ? Math.min(0.92, pathLength(zRun.pts) / 1.95) : 0.1;
    } else if (!target) {
      if (jRun && jRun.pts && pathLength(jRun.pts) >= 0.35) {
        activeLetter = 'J';
        trail = jRun.slice.map(f => ({ x: f.cjX, y: f.cjY }));
        progress = Math.min(0.92, pathLength(jRun.pts) / 1.15);
      } else if (zRun && zRun.pts && pathLength(zRun.pts) >= 0.45) {
        activeLetter = 'Z';
        trail = zRun.slice.map(f => ({ x: f.czX, y: f.czY }));
        progress = Math.min(0.92, pathLength(zRun.pts) / 1.95);
      }
    }

    if (now < cooldownUntil) {
      return { label: null, confidence: 0, progress: 0, trail, activeLetter };
    }

    let hit = null;
    if (jRun?.ready) {
      hit = matchBestSubwindow(jRun.slice, 'jX', 'jY', matchJPath, 6, 220);
    }
    if (!hit && zRun?.ready) {
      hit = matchBestSubwindow(zRun.slice, 'zX', 'zY', matchZPath, 9, 300);
    }

    if (hit) {
      cooldownUntil = now + COOLDOWN_MS;
      const finalTrail = hit.label === 'J'
        ? (jRun?.slice.map(f => ({ x: f.cjX, y: f.cjY })) ?? trail)
        : (zRun?.slice.map(f => ({ x: f.czX, y: f.czY })) ?? trail);
      reset();
      return {
        label: hit.label,
        confidence: hit.confidence,
        distance: hit.distance,
        progress: 1,
        trail: finalTrail,
        activeLetter: hit.label,
      };
    }

    return { label: null, confidence: 0, progress, trail, activeLetter };
  }

  return { update, reset };
}

// Vẽ vệt quỹ đạo ngón tay phát sáng mềm ngay trên canvas camera khi đang vẽ chữ J hoặc Z.
export function drawMotionTrail(canvas, trail, color = '#2DD4BF') {
  if (!canvas || !trail || trail.length < 2) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 1; i < trail.length; i++) {
    const ratio = i / (trail.length - 1);
    const a = trail[i - 1];
    const b = trail[i];
    ctx.beginPath();
    ctx.moveTo(a.x * W, a.y * H);
    ctx.lineTo(b.x * W, b.y * H);
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.2 + ratio * 0.75;
    ctx.lineWidth = 3 + ratio * 7;
    ctx.stroke();
  }
  const tip = trail[trail.length - 1];
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(tip.x * W, tip.y * H, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.restore();
}
