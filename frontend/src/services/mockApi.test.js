import assert from 'node:assert/strict';
import test from 'node:test';
import * as api from './mockApi.js';
import { mockCoachReply } from './mockCoach.js';
import { awardAchievements, emptyProgress, STATIC_LETTERS, summarizeProgress, vietnamWeekStart } from '../utils/gamification.js';
import { decodeJwtPayload, encodeBase64UrlJson, isJwtExpired } from '../utils/jwt.js';
import { STRINGS } from '../i18n/strings.js';

test('Vietnam midnight, Monday boundaries and expired streak', () => {
  const now = '2026-12-06T17:00:00Z';
  assert.equal(vietnamWeekStart(now), '2026-12-07');
  const summary = summarizeProgress({
    events: [
      { amount: 10, createdAt: '2026-12-03T17:00:00Z' },
      { amount: 20, createdAt: '2026-12-04T17:00:00Z' },
    ],
    dailyGoal: 20,
    achievements: [],
    lessons: {},
  }, now);
  assert.deepEqual(summary.streak, { current: 0, best: 2, lastActiveDate: '2026-12-05' });
  assert.equal(summary.dailyGoal.todayXp, 0);
});

test('UTF-8 base64url JWT helpers handle Vietnamese names and reject missing exp', () => {
  const futureExp = Math.floor(Date.now() / 1000) + 3600;
  const header = encodeBase64UrlJson({ alg: 'none', typ: 'JWT' });
  const utf8Token = `${header}.${encodeBase64UrlJson({ userId: 1, username: 'Phan Khải Điền', exp: futureExp })}.sig`;
  assert.equal(decodeJwtPayload(utf8Token).username, 'Phan Khải Điền');
  assert.equal(isJwtExpired(utf8Token), false);

  const noExpToken = `${header}.${encodeBase64UrlJson({ userId: 1, username: 'NoExp' })}.sig`;
  assert.equal(isJwtExpired(noExpToken), true);

  const expiredToken = `${header}.${encodeBase64UrlJson({ userId: 1, exp: 1000 })}.sig`;
  assert.equal(isJwtExpired(expiredToken), true);
});

test('alphabet_complete unlocks at 24 static letters and ignores J/Z', () => {
  const progress = emptyProgress();
  const now = '2026-12-09T00:00:00Z';
  const almost = [...STATIC_LETTERS.slice(0, 23), 'J', 'Z'];
  assert.deepEqual(awardAchievements(progress, almost, now, { correctSign: true }), ['first_sign']);
  assert.deepEqual(awardAchievements(progress, STATIC_LETTERS, now, { correctSign: true }), ['alphabet_complete']);
});

test('mockCoachReply answers single-letter questions using STRINGS hints without false positives', () => {
  const enR = mockCoachReply({ messages: [{ role: 'user', content: 'How do I sign R?' }], context: { lang: 'en' } });
  assert.ok(enR.includes(STRINGS.en.voice.hints.R));

  const viM = mockCoachReply({ messages: [{ role: 'user', content: 'Cách làm chữ M' }], context: { lang: 'vi' } });
  assert.ok(viM.includes(STRINGS.vi.voice.hints.M));

  const viA = mockCoachReply({ messages: [{ role: 'user', content: 'chữ A' }], context: { lang: 'vi' } });
  assert.ok(viA.includes(STRINGS.vi.voice.hints.A));

  // Should NOT falsely treat "a" in "sign a letter" as letter A
  const generic = mockCoachReply({ messages: [{ role: 'user', content: 'How do I sign a letter?' }], context: { lang: 'en' } });
  assert.equal(generic.includes(STRINGS.en.voice.hints.A), false);
});

test('mock progress, settings, Coach auth, case-insensitive email, quota order, and weekly rankings', async () => {
  const storage = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key),
    },
  });

  // Corrupted storage falls back safely instead of crashing
  storage.set('mock:users', '{"corrupt":true}');
  storage.set('mock:progress', '["not-an-object"]');

  await api.registerUser('Điền Học', '  Learner@Example.COM ', 'example password');
  await assert.rejects(api.registerUser('Dup', 'learner@example.com', 'example password'), { status: 409 });
  const { token, user } = await api.loginUser('LEARNER@example.com', 'example password');
  assert.equal(user.username, 'Điền Học');
  assert.equal(user.email, 'learner@example.com');

  assert.deepEqual((await api.fetchSummary(token)).dailyGoal, { target: 20, todayXp: 0 });
  await api.updateSettings({ dailyGoal: 50 }, token);
  const wrong = await api.savePracticeResult({ targetLabel: 'A', predictedLabel: 'B', isCorrect: false }, token);
  assert.equal(wrong.xpGained, 0);
  const correct = await api.savePracticeResult({ targetLabel: 'A', predictedLabel: 'A', isCorrect: true }, token);
  assert.deepEqual(correct.newAchievements, ['first_sign']);

  const perfect = await api.completeLesson('a-e-letters', { correct: 8, total: 8 }, token);
  assert.equal(perfect.xpGained, 50);
  assert.deepEqual(perfect.newAchievements, ['perfect_lesson']);

  // Lesson letters sync into practice stats so /learn and /progress stay consistent
  const stats = await api.fetchPracticeStats(token);
  const trackedLabels = new Set(stats.byLabel.map(row => row.targetLabel));
  for (const l of ['A', 'B', 'C', 'D', 'E']) assert.equal(trackedLabels.has(l), true);

  // total: 0 is rejected; 0/8 is a valid 0-star completion preserving previous best stars
  await assert.rejects(api.completeLesson('a-e-letters', { correct: 0, total: 0 }, token), { status: 400 });
  const zeroStar = await api.completeLesson('a-e-letters', { correct: 0, total: 8 }, token);
  assert.equal(zeroStar.stars, 0);
  assert.equal(zeroStar.xpGained, 20);
  assert.equal(zeroStar.summary.lessons['a-e-letters'].stars, 3);
  assert.deepEqual(zeroStar.summary.dailyGoal, { target: 50, todayXp: 80 });
  assert.deepEqual((await api.fetchLeaderboard()).entries, [{ rank: 1, username: 'Điền Học', xp: 80 }]);

  const chat = { messages: [{ role: 'user', content: 'camera' }], context: { lang: 'vi' } };
  await assert.rejects(api.sendChat(chat), { status: 401 });
  // Invalid request must NOT increment daily quota
  await assert.rejects(api.sendChat({}, token), { status: 400, message: 'chat_invalid_request' });
  assert.equal(storage.get('mock:chatQuota'), undefined);

  assert.match((await api.sendChat(chat, token)).reply, /bàn tay/u);
  assert.equal(JSON.parse(storage.get('mock:chatQuota'))['1'].count, 1);

  storage.set('mock:chatQuota', JSON.stringify({ 1: { count: 100, reset: Date.now() + 86400000 } }));
  await assert.rejects(api.sendChat(chat, token), { status: 429, message: 'chat_quota_exceeded' });
  delete globalThis.localStorage;
});
