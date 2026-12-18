import { LETTERS } from './handFeatures.js';
import { MOTION_LETTERS } from './letters.js';

const units = [
  ['ABCDE', ['BAD', 'DAD', 'CAB', 'BED']],
  ['FGHIJ', ['FIG', 'JIG', 'JADE', 'CHIEF']],
  ['KLMNO', ['MILK', 'LION', 'MOON', 'KIND']],
  ['PQRST', ['STAR', 'SPORT', 'QUEST', 'PART']],
  ['UVWXYZ', ['WAVE', 'ZOO', 'QUIZ', 'WAX']],
];

export const curriculum = units.map(([range, words]) => {
  const letters = [...range];
  const id = `${range[0].toLowerCase()}-${range.at(-1).toLowerCase()}`;
  return {
    id,
    range: `${range[0]}–${range.at(-1)}`,
    motion: [...range].filter(letter => MOTION_LETTERS.includes(letter)),
    lessons: [
      { id: `${id}-letters`, kind: 'letters', letters },
      { id: `${id}-review`, kind: 'review', letters },
      { id: `${id}-words`, kind: 'words', words },
    ],
  };
});

export const lessons = curriculum.flatMap(unit => unit.lessons);
export const smartReview = { id: 'smart-review', kind: 'smart' };

export function lessonUnlocked(id, completed) {
  if (id === smartReview.id) return true;
  const index = lessons.findIndex(lesson => lesson.id === id);
  return index >= 0 && (Object.hasOwn(completed, id)
    || lessons.slice(0, index).every(lesson => Object.hasOwn(completed, lesson.id)));
}

export function reviewLetters(available, stats, completed = {}, now = Date.now()) {
  const accuracy = new Map(stats?.byLabel?.map(row => [row.targetLabel, row.accuracy]));
  const lastSeen = new Map();
  function record(letter, date) {
    const seenAt = Date.parse(date);
    if (Number.isFinite(seenAt)) lastSeen.set(letter, Math.max(lastSeen.get(letter) ?? 0, seenAt));
  }
  for (const entry of stats?.recent ?? []) record(entry.targetLabel, entry.createdAt);
  for (const lesson of lessons) {
    const date = completed[lesson.id]?.completedAt;
    const letters = lesson.letters ?? [...new Set(lesson.words.join(''))];
    if (date) letters.forEach(letter => record(letter, date));
  }
  return LETTERS.filter(letter => available.has(letter))
    .map(letter => {
      const weakness = 100 - (accuracy.get(letter) ?? 100);
      const days = (now - (lastSeen.get(letter) ?? 0)) / 86_400_000;
      return { letter, priority: weakness + Math.min(31, Math.max(0, days)) * 2 };
    })
    .sort((a, b) => b.priority - a.priority || a.letter.localeCompare(b.letter))
    .map(entry => entry.letter)
    .slice(0, 8);
}

export function lessonQuestions(lesson, dataset, stats, completed) {
  const available = new Set(dataset.map(sample => sample.label));
  // J và Z được nhận diện trực tiếp bằng quỹ đạo ngón tay (motionRecognizer) nên luôn sẵn sàng khi có dataset
  if (dataset.length > 0) {
    for (const letter of MOTION_LETTERS) available.add(letter);
  }
  const prompts = lesson.kind === 'smart' ? reviewLetters(available, stats, completed)
    : lesson.kind === 'words' ? lesson.words.filter(word => [...word].every(letter => available.has(letter)))
    : lesson.letters.filter(letter => available.has(letter));
  if (!prompts.length) return [];
  const ordered = lesson.kind === 'review' ? [...prompts].reverse() : prompts;
  return Array.from({ length: 8 }, (_, index) => ordered[index % ordered.length]);
}
