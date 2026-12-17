const pool = require('../config/db');
const { withUserProgress, readSummary, awardXp } = require('../services/gamification');

const VALID_LABEL_RE = /^[A-Z]$|^(?:space|delete|idle)$/i;
const MAX_DISTANCE = 1000;

function normalizePracticeLabel(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed || [...trimmed].length > 50 || !VALID_LABEL_RE.test(trimmed)) {
    return null;
  }
  return trimmed;
}

function isValidDistance(distance) {
  if (distance == null) return true;
  return typeof distance === 'number' && Number.isFinite(distance) && distance >= 0 && distance <= MAX_DISTANCE;
}

const createPracticeResult = async (req, res) => {
  const userId = req.user.userId;
  const { targetLabel: rawTarget, predictedLabel: rawPredicted, isCorrect, distance } = req.body ?? {};
  const targetLabel = normalizePracticeLabel(rawTarget);
  const predictedLabel = normalizePracticeLabel(rawPredicted);

  if (!targetLabel || !predictedLabel || typeof isCorrect !== 'boolean' || !isValidDistance(distance)) {
    return res.status(400).json({ message: 'Dữ liệu luyện tập không hợp lệ' });
  }
  // Không tin isCorrect từ client: tự tính lại từ 2 nhãn đã chuẩn hoá
  if (isCorrect !== (targetLabel === predictedLabel)) {
    return res.status(400).json({ message: 'isCorrect không khớp với targetLabel/predictedLabel' });
  }

  const result = await withUserProgress(userId, async (db, now) => {
    const [insert] = await db.query(
      `INSERT INTO practice_results
        (user_id, target_label, predicted_label, is_correct, distance)
       VALUES (?, ?, ?, ?, ?)`,
      [userId, targetLabel, predictedLabel, isCorrect ? 1 : 0, distance ?? null]
    );
    const { xpGained, newAchievements } = isCorrect
      ? await awardXp(db, userId, now, { amount: 10, source: 'practice' })
      : { xpGained: 0, newAchievements: [] };
    return { resultId: insert.insertId, xpGained, summary: await readSummary(db, userId, now), newAchievements };
  });
  res.status(201).json({ message: 'Đã lưu kết quả luyện tập', ...result });
};

const getPracticeStats = async (req, res) => {
  const userId = req.user.userId;

  try {
    const [[summary]] = await pool.query(
      `SELECT
        COUNT(*) AS attempts,
        COALESCE(SUM(is_correct), 0) AS correct,
        ROUND(COALESCE(AVG(is_correct), 0) * 100) AS accuracy,
        ROUND(AVG(distance), 4) AS avgDistance
       FROM practice_results
       WHERE user_id = ?`,
      [userId]
    );

    const [byLabel] = await pool.query(
      `SELECT
        target_label AS targetLabel,
        COUNT(*) AS attempts,
        COALESCE(SUM(is_correct), 0) AS correct,
        ROUND(COALESCE(AVG(is_correct), 0) * 100) AS accuracy
       FROM practice_results
       WHERE user_id = ?
       GROUP BY target_label
       ORDER BY accuracy ASC, attempts DESC, target_label ASC`,
      [userId]
    );

    const [recent] = await pool.query(
      `SELECT
        target_label AS targetLabel,
        predicted_label AS predictedLabel,
        is_correct AS isCorrect,
        distance,
        created_at AS createdAt
       FROM practice_results
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 12`,
      [userId]
    );

    res.json({
      summary: {
        attempts: Number(summary.attempts),
        correct: Number(summary.correct),
        accuracy: Number(summary.accuracy),
        avgDistance: summary.avgDistance == null ? null : Number(summary.avgDistance),
      },
      byLabel: byLabel.map(r => ({
        targetLabel: r.targetLabel,
        attempts: Number(r.attempts),
        correct: Number(r.correct),
        accuracy: Number(r.accuracy),
      })),
      recent: recent.map(item => ({
        ...item,
        isCorrect: Boolean(item.isCorrect),
        distance: item.distance == null ? null : Number(item.distance),
      })),
    });
  } catch (err) {
    console.error('[practice]', pool.describeDbError(err));
    res.status(500).json({ message: 'Lỗi server' });
  }
};

module.exports = { createPracticeResult, getPracticeStats, normalizePracticeLabel, isValidDistance };
