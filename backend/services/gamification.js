const pool = require('../config/db');
const { inTransaction } = require('../config/transaction');
const {
    DAY_MS, vietnamDate, vietnamWeekStart, vietnamMidnight, levelFor,
    lessonXp, currentStreak, advanceStreak, earnedAchievements,
} = require('./gamificationRules');

const sqlTimestamp = date => date.toISOString().slice(0, -1).replace('T', ' ');
const isoTimestamp = value => new Date(value.replace(' ', 'T') + 'Z').toISOString();

// Kết quả do trình duyệt chấm nên không kiểm chứng được: trần XP/ngày để bảng xếp hạng không bị farm.
const DAILY_XP_CAP = 500;
const STATIC_ALPHABET_COUNT = 24; // 26 chữ cái trừ J và Z (cần chuyển động)
const LEADERBOARD_CACHE_TTL_MS = 30_000;

let leaderboardCache = null; // { weekStart, data, cachedAt, expiresAt }
let leaderboardInFlight = null; // { weekStart, promise }

function clearLeaderboardCache() {
    leaderboardCache = null;
    leaderboardInFlight = null;
}

function dateRange(firstDate, days) {
    const start = vietnamMidnight(firstDate);
    return [sqlTimestamp(start), sqlTimestamp(new Date(start.getTime() + days * DAY_MS))];
}

async function getStats(db, userId) {
    const [[row]] = await db.query(
        `SELECT xp, streak_current, streak_best, CAST(last_active_date AS CHAR) AS lastActiveDate, daily_goal
         FROM user_stats WHERE user_id = ?`,
        [userId]
    );
    return {
        xp: Number(row?.xp ?? 0),
        streak: {
            current: Number(row?.streak_current ?? 0),
            best: Number(row?.streak_best ?? 0),
            lastActiveDate: row?.lastActiveDate ?? null,
        },
        target: Number(row?.daily_goal ?? 20),
    };
}

async function readSummary(db, userId, now) {
    const today = vietnamDate(now);
    const { xp, streak, target } = await getStats(db, userId);
    const [[daily]] = await db.query(
        `SELECT COALESCE(SUM(amount), 0) AS xp FROM xp_events
         WHERE user_id = ? AND created_at >= ? AND created_at < ?`,
        [userId, ...dateRange(today, 1)]
    );
    const [achievements] = await db.query(
        `SELECT achievement_id AS id, CAST(unlocked_at AS CHAR) AS unlockedAt
         FROM user_achievements WHERE user_id = ? ORDER BY unlocked_at, achievement_id`,
        [userId]
    );
    const [lessons] = await db.query(
        `SELECT lesson_id AS id, stars, CAST(completed_at AS CHAR) AS completedAt
         FROM lesson_progress WHERE user_id = ?`,
        [userId]
    );

    return {
        xp,
        level: levelFor(xp),
        streak: { ...streak, current: currentStreak(streak, today) },
        dailyGoal: { target, todayXp: Number(daily.xp) },
        achievements: achievements.map(({ id, unlockedAt }) => ({ id, unlockedAt: isoTimestamp(unlockedAt) })),
        lessons: Object.fromEntries(lessons.map(({ id, stars, completedAt }) =>
            [id, { stars: Number(stars), completedAt: isoTimestamp(completedAt) }])),
    };
}

async function withUserProgress(userId, work) {
    return inTransaction(async db => {
        // All progress writers lock the same user row, including when stats do not exist yet.
        const [[user]] = await db.query('SELECT id FROM users WHERE id = ? FOR UPDATE', [userId]);
        if (!user) {
            const err = new Error('Tài khoản không tồn tại');
            err.status = 401;
            throw err;
        }
        return work(db, new Date());
    });
}

async function awardXp(db, userId, now, { amount: requested, source, stars, lessonTotal }) {
    const stats = await getStats(db, userId);
    const [[today]] = await db.query(
        `SELECT COALESCE(SUM(amount), 0) AS xp FROM xp_events
         WHERE user_id = ? AND created_at >= ? AND created_at < ?`,
        [userId, ...dateRange(vietnamDate(now), 1)]
    );
    const amount = Math.max(0, Math.min(requested, DAILY_XP_CAP - Number(today.xp)));
    const xp = stats.xp + amount;
    const streak = advanceStreak(stats.streak, vietnamDate(now));
    const timestamp = sqlTimestamp(now);
    await db.query(
        `INSERT INTO user_stats (user_id, xp, streak_current, streak_best, last_active_date)
         VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE
         xp = ?, streak_current = ?, streak_best = ?, last_active_date = ?`,
        [userId, xp, streak.current, streak.best, streak.lastActiveDate,
            xp, streak.current, streak.best, streak.lastActiveDate]
    );
    if (amount > 0) {
        await db.query(
            'INSERT INTO xp_events (user_id, amount, source, created_at) VALUES (?, ?, ?, ?)',
            [userId, amount, source, timestamp]
        );
    }

    const [existing] = await db.query(
        'SELECT achievement_id FROM user_achievements WHERE user_id = ?', [userId]
    );
    const unlocked = new Set(existing.map(row => row.achievement_id));

    const correctSign = source === 'practice';
    let alphabetComplete = false;
    if (correctSign && !unlocked.has('alphabet_complete')) {
        const [[row]] = await db.query(
            `SELECT COUNT(DISTINCT UPPER(target_label)) AS letters
             FROM practice_results
             WHERE user_id = ? AND is_correct = 1
               AND OCTET_LENGTH(target_label) = 1
               AND ASCII(UPPER(target_label)) BETWEEN 65 AND 90
               AND UPPER(target_label) NOT IN ('J', 'Z')`,
            [userId]
        );
        alphabetComplete = Number(row.letters) >= STATIC_ALPHABET_COUNT;
    }

    const eligible = earnedAchievements({
        xp,
        streak: streak.current,
        correctSign,
        alphabetComplete,
        stars,
        lessonTotal,
    });
    const newAchievements = eligible.filter(id => !unlocked.has(id));
    if (newAchievements.length) {
        await db.query(
            'INSERT INTO user_achievements (user_id, achievement_id, unlocked_at) VALUES ?',
            [newAchievements.map(id => [userId, id, timestamp])]
        );
    }
    return { xpGained: amount, newAchievements };
}

async function getSummary(userId) {
    const [[user]] = await pool.query('SELECT id FROM users WHERE id = ?', [userId]);
    if (!user) {
        const err = new Error('Tài khoản không tồn tại');
        err.status = 401;
        throw err;
    }
    return readSummary(pool, userId, new Date());
}

function updateDailyGoal(userId, goal) {
    return withUserProgress(userId, async (db, now) => {
        await db.query(
            'INSERT INTO user_stats (user_id, daily_goal) VALUES (?, ?) ON DUPLICATE KEY UPDATE daily_goal = ?',
            [userId, goal, goal]
        );
        return readSummary(db, userId, now);
    });
}

function completeLesson(userId, lessonId, stars, total) {
    return withUserProgress(userId, async (db, now) => {
        const timestamp = sqlTimestamp(now);
        const [[existing]] = await db.query(
            'SELECT stars FROM lesson_progress WHERE user_id = ? AND lesson_id = ?',
            [userId, lessonId]
        );
        const previousStars = existing ? Number(existing.stars) : null;

        if (stars === 0) {
            if (!existing) {
                await db.query(
                    'INSERT INTO lesson_progress (user_id, lesson_id, stars, completed_at) VALUES (?, ?, 0, ?)',
                    [userId, lessonId, timestamp]
                );
            }
            return {
                xpGained: 0,
                stars: 0,
                summary: await readSummary(db, userId, now),
                newAchievements: [],
            };
        }

        await db.query(
            `INSERT INTO lesson_progress (user_id, lesson_id, stars, completed_at) VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE stars = GREATEST(stars, ?), completed_at = ?`,
            [userId, lessonId, stars, timestamp, stars, timestamp]
        );
        const amount = lessonXp({ stars, previousStars });
        const { xpGained, newAchievements } = await awardXp(db, userId, now, {
            amount,
            source: 'lesson',
            stars,
            lessonTotal: total,
        });
        return { xpGained, stars, summary: await readSummary(db, userId, now), newAchievements };
    });
}

async function weeklyLeaderboard(now = new Date()) {
    const nowMs = now.getTime();
    const weekStart = vietnamWeekStart(now);

    if (
        leaderboardCache
        && leaderboardCache.weekStart === weekStart
        && nowMs >= leaderboardCache.cachedAt
        && nowMs < leaderboardCache.expiresAt
    ) {
        return leaderboardCache.data;
    }

    if (leaderboardInFlight && leaderboardInFlight.weekStart === weekStart) {
        return leaderboardInFlight.promise;
    }

    const promise = (async () => {
        const [rows] = await pool.query(
            `SELECT u.username, SUM(e.amount) AS xp
             FROM xp_events e JOIN users u ON u.id = e.user_id
             WHERE e.created_at >= ? AND e.created_at < ?
             GROUP BY u.id, u.username ORDER BY xp DESC, u.id ASC LIMIT 20`,
            dateRange(weekStart, 7)
        );
        const data = {
            weekStart,
            entries: rows.map(({ username, xp }, index) => ({ rank: index + 1, username, xp: Number(xp) })),
        };
        leaderboardCache = {
            weekStart,
            data,
            cachedAt: nowMs,
            expiresAt: nowMs + LEADERBOARD_CACHE_TTL_MS,
        };
        return data;
    })().finally(() => {
        if (leaderboardInFlight?.promise === promise) {
            leaderboardInFlight = null;
        }
    });

    leaderboardInFlight = { weekStart, promise };
    return promise;
}

module.exports = {
    withUserProgress,
    readSummary,
    awardXp,
    getSummary,
    updateDailyGoal,
    completeLesson,
    weeklyLeaderboard,
    clearLeaderboardCache,
};
