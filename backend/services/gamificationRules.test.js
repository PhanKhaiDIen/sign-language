const test = require('node:test');
const assert = require('node:assert/strict');
const {
    vietnamDate, vietnamWeekStart, vietnamMidnight, levelFor, starsFor,
    currentStreak, advanceStreak, earnedAchievements,
} = require('./gamificationRules');

test('Vietnam midnight and Monday at the UTC year boundary', () => {
    const before = new Date('2023-12-31T16:59:59.999Z');
    const after = new Date('2023-12-31T17:00:00.000Z');
    assert.equal(vietnamDate(before), '2023-12-31');
    assert.equal(vietnamDate(after), '2024-01-01');
    assert.equal(vietnamWeekStart(before), '2023-12-25');
    assert.equal(vietnamWeekStart(after), '2024-01-01');
    assert.equal(vietnamMidnight('2024-01-01').toISOString(), after.toISOString());
});

test('level and lesson star thresholds, including a zero-question completion', () => {
    assert.deepEqual([0, 49, 50, 199, 200, 450].map(levelFor), [1, 1, 2, 2, 3, 4]);
    assert.deepEqual([0, 11, 12, 15, 16, 18, 19, 20].map(n => starsFor(n, 20)),
        [0, 0, 1, 1, 2, 2, 3, 3]);
    assert.equal(starsFor(0, 0), 0);
});

test('streak advances once per date and preserves the record through gaps', () => {
    const empty = { current: 0, best: 0, lastActiveDate: null };
    const first = advanceStreak(empty, '2024-02-28');
    assert.deepEqual(first, { current: 1, best: 1, lastActiveDate: '2024-02-28' });
    assert.deepEqual(advanceStreak(first, '2024-02-28'), first);
    const second = advanceStreak(first, '2024-02-29');
    assert.equal(currentStreak(second, '2024-03-01'), 2);
    assert.equal(currentStreak(second, '2024-03-02'), 0);
    assert.deepEqual(advanceStreak(second, '2024-03-02'),
        { current: 1, best: 2, lastActiveDate: '2024-03-02' });
});

test('eligibility checks badge thresholds and signing milestones', () => {
    assert.deepEqual(earnedAchievements({ xp: 99, streak: 2, stars: 2 }), []);
    assert.deepEqual(earnedAchievements({ xp: 100, streak: 3, correctSign: true }),
        ['first_sign', 'streak_3', 'xp_100']);
    assert.deepEqual(earnedAchievements({ xp: 500, streak: 7, stars: 3, alphabetComplete: true }),
        ['streak_3', 'streak_7', 'xp_100', 'xp_500', 'perfect_lesson', 'alphabet_complete']);
});
