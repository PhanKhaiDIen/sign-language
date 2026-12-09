const DAY_MS = 86_400_000;
const VIETNAM_OFFSET_MS = 7 * 3_600_000;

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

function currentStreak(streak, today) {
    const yesterday = new Date(Date.parse(today) - DAY_MS).toISOString().slice(0, 10);
    return streak.lastActiveDate && streak.lastActiveDate >= yesterday ? streak.current : 0;
}

function advanceStreak(streak, today) {
    const current = currentStreak(streak, today) + (streak.lastActiveDate === today ? 0 : 1);
    return { current, best: Math.max(current, streak.best), lastActiveDate: today };
}

function earnedAchievements({ xp, streak, correctSign, alphabetComplete, stars }) {
    return Object.entries({
        first_sign: correctSign,
        streak_3: streak >= 3,
        streak_7: streak >= 7,
        xp_100: xp >= 100,
        xp_500: xp >= 500,
        perfect_lesson: stars === 3,
        alphabet_complete: alphabetComplete,
    }).filter(([, earned]) => earned).map(([id]) => id);
}

module.exports = {
    DAY_MS, vietnamDate, vietnamWeekStart, vietnamMidnight, levelFor, starsFor,
    currentStreak, advanceStreak, earnedAchievements,
};
