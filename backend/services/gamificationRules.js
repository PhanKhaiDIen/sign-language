const DAY_MS = 86_400_000;
const VIETNAM_OFFSET_MS = 7 * 3_600_000;

// Danh sách bài học thật khớp với frontend/src/utils/curriculum.js (5 đơn vị × 3 bài + smart-review)
const VALID_LESSON_IDS = new Set([
    'a-e-letters', 'a-e-review', 'a-e-words',
    'f-j-letters', 'f-j-review', 'f-j-words',
    'k-o-letters', 'k-o-review', 'k-o-words',
    'p-t-letters', 'p-t-review', 'p-t-words',
    'u-z-letters', 'u-z-review', 'u-z-words',
    'smart-review',
]);

const REPLAY_LESSON_XP = 5;

function isValidLessonId(lessonId) {
    return typeof lessonId === 'string' && VALID_LESSON_IDS.has(lessonId);
}

function vietnamDate(now) {
    return new Date(now.getTime() + VIETNAM_OFFSET_MS).toISOString().slice(0, 10);
}

function vietnamWeekStart(now) {
    const local = new Date(now.getTime() + VIETNAM_OFFSET_MS);
    local.setUTCDate(local.getUTCDate() - (local.getUTCDay() + 6) % 7);
    return local.toISOString().slice(0, 10);
}

function vietnamMidnight(date) {
    return new Date(Date.parse(date) - VIETNAM_OFFSET_MS);
}

function levelFor(xp) {
    return Math.floor(Math.sqrt(xp / 50)) + 1;
}

function starsFor(correct, total) {
    const accuracy = total === 0 ? 0 : correct / total;
    if (accuracy >= 0.95) return 3;
    if (accuracy >= 0.8) return 2;
    if (accuracy >= 0.6) return 1;
    return 0;
}

function lessonXp({ stars, previousStars }) {
    if (!Number.isInteger(stars) || stars <= 0) return 0;
    if (previousStars == null || previousStars <= 0) {
        return 20 + 10 * stars;
    }
    if (stars > previousStars) {
        return 10 * (stars - previousStars);
    }
    return REPLAY_LESSON_XP;
}

function currentStreak(streak, today) {
    const yesterday = new Date(Date.parse(today) - DAY_MS).toISOString().slice(0, 10);
    return streak.lastActiveDate && streak.lastActiveDate >= yesterday ? streak.current : 0;
}

function advanceStreak(streak, today) {
    if (streak.lastActiveDate && streak.lastActiveDate >= today) {
        return { ...streak };
    }
    const current = currentStreak(streak, today) + 1;
    return { current, best: Math.max(current, streak.best), lastActiveDate: today };
}

function earnedAchievements({ xp, streak, correctSign, alphabetComplete, stars, lessonTotal }) {
    return Object.entries({
        first_sign: Boolean(correctSign),
        streak_3: streak >= 3,
        streak_7: streak >= 7,
        xp_100: xp >= 100,
        xp_500: xp >= 500,
        perfect_lesson: stars === 3 && Number.isInteger(lessonTotal) && lessonTotal >= 3,
        alphabet_complete: Boolean(alphabetComplete),
    }).filter(([, earned]) => earned).map(([id]) => id);
}

module.exports = {
    DAY_MS,
    VALID_LESSON_IDS,
    REPLAY_LESSON_XP,
    isValidLessonId,
    vietnamDate,
    vietnamWeekStart,
    vietnamMidnight,
    levelFor,
    starsFor,
    lessonXp,
    currentStreak,
    advanceStreak,
    earnedAchievements,
};
