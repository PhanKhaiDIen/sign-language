const test = require('node:test');
const assert = require('node:assert/strict');
const {
    vietnamDate, vietnamWeekStart, vietnamMidnight, levelFor, starsFor, lessonXp,
    isValidLessonId, VALID_LESSON_IDS, currentStreak, advanceStreak, earnedAchievements,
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

test('lesson allowlist matches curriculum and lessonXp curbs replay farming', () => {
    assert.equal(VALID_LESSON_IDS.size, 16);
    assert.equal(isValidLessonId('a-e-letters'), true);
    assert.equal(isValidLessonId('f-j-review'), true);
    assert.equal(isValidLessonId('k-o-words'), true);
    assert.equal(isValidLessonId('p-t-letters'), true);
    assert.equal(isValidLessonId('u-z-words'), true);
    assert.equal(isValidLessonId('smart-review'), true);
    assert.equal(isValidLessonId('unknown-lesson'), false);
    assert.equal(isValidLessonId(''), false);

    assert.equal(lessonXp({ stars: 0, previousStars: null }), 0);
    assert.equal(lessonXp({ stars: 1, previousStars: null }), 30);
    assert.equal(lessonXp({ stars: 2, previousStars: 0 }), 40);
    assert.equal(lessonXp({ stars: 3, previousStars: null }), 50);
    // Star improvement pays delta only; replay without improvement pays reduced 5 XP
    assert.equal(lessonXp({ stars: 2, previousStars: 1 }), 10);
    assert.equal(lessonXp({ stars: 3, previousStars: 1 }), 20);
    assert.equal(lessonXp({ stars: 3, previousStars: 3 }), 5);
    assert.equal(lessonXp({ stars: 2, previousStars: 3 }), 5);
});

test('streak advances once per date, preserves record through gaps, and guards backward clock skew', () => {
    const empty = { current: 0, best: 0, lastActiveDate: null };
    const first = advanceStreak(empty, '2024-02-28');
    assert.deepEqual(first, { current: 1, best: 1, lastActiveDate: '2024-02-28' });
    assert.deepEqual(advanceStreak(first, '2024-02-28'), first);
    const second = advanceStreak(first, '2024-02-29');
    assert.equal(currentStreak(second, '2024-03-01'), 2);
    assert.equal(currentStreak(second, '2024-03-02'), 0);
    // Backward clock skew: lastActiveDate > today must leave streak untouched
    assert.deepEqual(advanceStreak(second, '2024-02-28'), second);
    assert.deepEqual(advanceStreak(second, '2024-03-02'),
        { current: 1, best: 2, lastActiveDate: '2024-03-02' });
});

test('eligibility checks badge thresholds, signing milestones, and perfect_lesson total >= 3', () => {
    assert.deepEqual(earnedAchievements({ xp: 99, streak: 2, stars: 2, lessonTotal: 8 }), []);
    assert.deepEqual(earnedAchievements({ xp: 100, streak: 3, correctSign: true }),
        ['first_sign', 'streak_3', 'xp_100']);
    // Short 1-2 question lesson must not unlock perfect_lesson
    assert.deepEqual(earnedAchievements({ xp: 50, streak: 1, stars: 3, lessonTotal: 2 }), []);
    assert.deepEqual(earnedAchievements({ xp: 500, streak: 7, stars: 3, lessonTotal: 8, alphabetComplete: true }),
        ['streak_3', 'streak_7', 'xp_100', 'xp_500', 'perfect_lesson', 'alphabet_complete']);
});
