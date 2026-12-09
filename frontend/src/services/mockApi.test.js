import assert from 'node:assert/strict';
import test from 'node:test';
import * as api from './mockApi.js';
import { summarizeProgress, vietnamWeekStart } from '../utils/gamification.js';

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

test('mock progress, settings, Coach auth and weekly rankings', async () => {
  const storage = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
  });
  await api.registerUser('Learner', 'learner@example.com', 'example password');
  const { token } = await api.loginUser('learner@example.com', 'example password');
  assert.deepEqual((await api.fetchSummary(token)).dailyGoal, { target: 20, todayXp: 0 });
  await api.updateSettings({ dailyGoal: 50 }, token);
  const wrong = await api.savePracticeResult({ targetLabel: 'A', predictedLabel: 'B', isCorrect: false }, token);
  assert.equal(wrong.xpGained, 0);
  const correct = await api.savePracticeResult({ targetLabel: 'A', predictedLabel: 'A', isCorrect: true }, token);
  assert.deepEqual(correct.newAchievements, ['first_sign']);
  const perfect = await api.completeLesson('a-e-letters', { correct: 8, total: 8 }, token);
  assert.equal(perfect.xpGained, 50);
  assert.deepEqual(perfect.newAchievements, ['perfect_lesson']);
  const empty = await api.completeLesson('a-e-letters', { correct: 0, total: 0 }, token);
  assert.equal(empty.stars, 0);
  assert.equal(empty.xpGained, 20);
  assert.equal(empty.summary.lessons['a-e-letters'].stars, 3);
  assert.deepEqual(empty.summary.dailyGoal, { target: 50, todayXp: 80 });
  assert.deepEqual((await api.fetchLeaderboard()).entries, [{ rank: 1, username: 'Learner', xp: 80 }]);
  const chat = { messages: [{ role: 'user', content: 'camera' }], context: { lang: 'vi' } };
  await assert.rejects(api.sendChat(chat), { status: 401 });
  await assert.rejects(api.sendChat({}, token), { status: 400, message: 'chat_invalid_request' });
  assert.match((await api.sendChat(chat, token)).reply, /bàn tay/u);
  storage.set('mock:chatQuota', JSON.stringify({ 1: { count: 100, reset: Date.now() + 86400000 } }));
  await assert.rejects(api.sendChat(chat, token), { status: 429, message: 'chat_quota_exceeded' });
  delete globalThis.localStorage;
});
