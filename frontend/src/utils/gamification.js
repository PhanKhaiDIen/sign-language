import { LETTERS } from './handFeatures.js';
import { MOTION_LETTERS } from './letters.js';

const DAY_MS = 86_400_000;
const VIETNAM_OFFSET_MS = 7 * 3_600_000;

export const STATIC_LETTERS = LETTERS.filter(letter => !MOTION_LETTERS.includes(letter));
const STATIC_LETTER_SET = new Set(STATIC_LETTERS);

export const ACHIEVEMENT_IDS = [
  'first_sign', 'streak_3', 'streak_7', 'xp_100', 'xp_500', 'perfect_lesson', 'alphabet_complete',
];

export const DAILY_GOALS = [20, 50, 100];

export function vietnamDate(date) {
  return new Date(new Date(date).getTime() + VIETNAM_OFFSET_MS).toISOString().slice(0, 10);
}

function daysFrom(date, days) {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

export function vietnamWeekStart(date) {
  const today = vietnamDate(date);
  const weekday = new Date(today).getUTCDay();
  return daysFrom(today, -((weekday + 6) % 7));
}

export function lessonStars(correct, total) {
  const accuracy = total ? correct / total : 0;
  if (accuracy >= 0.95) return 3;
  if (accuracy >= 0.8) return 2;
  if (accuracy >= 0.6) return 1;
  return 0;
}

export function emptyProgress() {
  return { events: [], dailyGoal: DAILY_GOALS[0], lessons: {}, achievements: [] };
}

export function summarizeProgress(progress, now) {
  const today = vietnamDate(now);
  const days = new Map();
  let xp = 0;
  for (const { amount, createdAt } of progress.events) {
    const day = vietnamDate(createdAt);
    days.set(day, (days.get(day) ?? 0) + amount);
    xp += amount;
  }

  let current = 0;
  let best = 0;
  let lastActiveDate = null;
  for (const day of [...days.keys()].sort()) {
    current = lastActiveDate === daysFrom(day, -1) ? current + 1 : 1;
    best = Math.max(current, best);
    lastActiveDate = day;
  }
  if (!lastActiveDate || lastActiveDate < daysFrom(today, -1)) current = 0;

  return {
    xp,
    level: Math.floor(Math.sqrt(xp / 50)) + 1,
    streak: { current, best, lastActiveDate },
    dailyGoal: { target: progress.dailyGoal, todayXp: days.get(today) ?? 0 },
    achievements: progress.achievements,
    lessons: progress.lessons,
  };
}

export function awardAchievements(progress, correctLabels, now, { correctSign = false, stars } = {}) {
  const { xp, streak } = summarizeProgress(progress, now);
  const alphabet = new Set(correctLabels.filter(label => STATIC_LETTER_SET.has(label)));
  const earned = {
    first_sign: correctSign,
    streak_3: streak.current >= 3,
    streak_7: streak.current >= 7,
    xp_100: xp >= 100,
    xp_500: xp >= 500,
    perfect_lesson: stars === 3,
    alphabet_complete: correctSign && alphabet.size >= STATIC_LETTER_SET.size,
  };
  const existing = new Set(progress.achievements.map(achievement => achievement.id));
  const newAchievements = ACHIEVEMENT_IDS.filter(id => earned[id] && !existing.has(id));
  progress.achievements.push(...newAchievements.map(id => ({ id, unlockedAt: now })));
  return newAchievements;
}

export function weeklyLeaderboard(users, accounts, now) {
  const weekStart = vietnamWeekStart(now);
  const nextWeek = daysFrom(weekStart, 7);
  const entries = users.map(({ id, username }) => {
    const events = accounts[id]?.events ?? [];
    const xp = events.reduce((sum, event) => {
      const day = vietnamDate(event.createdAt);
      return day >= weekStart && day < nextWeek ? sum + event.amount : sum;
    }, 0);
    return { id, username, xp };
  })
    .filter(entry => entry.xp > 0)
    .sort((a, b) => b.xp - a.xp || a.id - b.id)
    .slice(0, 20)
    .map(({ username, xp }, index) => ({ rank: index + 1, username, xp }));
  return { weekStart, entries };
}
