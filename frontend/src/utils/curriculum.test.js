import assert from 'node:assert/strict';
import test from 'node:test';
import { curriculum, lessonQuestions, lessons, lessonUnlocked, reviewLetters } from './curriculum.js';
import { LETTERS } from './handFeatures.js';

test('a completed zero-star lesson unlocks its successor', () => {
  assert.equal(lessonUnlocked(lessons[1].id, {}), false);
  assert.equal(lessonUnlocked(lessons[1].id, { [lessons[0].id]: { stars: 0 } }), true);
});

test('word lessons use only spellable prompts and handle missing samples', () => {
  const words = lessons.find(lesson => lesson.kind === 'words');
  assert.deepEqual(lessonQuestions(words, [{ label: 'A' }]), []);
  assert.deepEqual(lessonQuestions(words, [...'ABD'].map(label => ({ label }))), Array.from({ length: 8 }, (_, i) =>
    i % 2 ? 'DAD' : 'BAD'));
});

test('review prioritizes weak letters and includes motion letters J and Z when available', () => {
  const now = Date.parse('2026-12-09T00:00:00Z');
  const data = {
    byLabel: [{ targetLabel: 'B', accuracy: 10 }, { targetLabel: 'J', accuracy: 40 }],
    recent: [
      { targetLabel: 'B', createdAt: new Date(now).toISOString() },
      { targetLabel: 'J', createdAt: new Date(now).toISOString() },
    ],
  };
  assert.deepEqual(reviewLetters(new Set(['A', 'B', 'J', 'Z']), data, {}, now), ['B', 'A', 'Z', 'J']);
});

test('curriculum covers all 26 ASL letters including motion letters J and Z', () => {
  const covered = curriculum.flatMap(unit => unit.lessons[0].letters);
  assert.equal(covered.length, 26);
  assert.deepEqual(covered, LETTERS);
});
