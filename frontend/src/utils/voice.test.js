import assert from 'node:assert/strict';
import test from 'node:test';
import { cancelSpeech, claimDailyReminder, selectVoice, speak, splitSpeechChunks } from './voice.js';

test('voice selection prefers the exact locale, then the same language', () => {
  const british = { lang: 'en-GB' };
  const american = { lang: 'en-us' };
  const voices = [british, american];
  assert.equal(selectVoice(voices, 'en-US'), american);
  assert.equal(selectVoice(voices, 'en-AU'), british);
  assert.equal(selectVoice(voices, 'vi-VN'), undefined);
  assert.equal(selectVoice([], 'en-US'), undefined);
});

test('a daily reminder can be claimed once per account per day', () => {
  const values = new Map();
  const host = { localStorage: { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) } };
  assert.equal(claimDailyReminder(host, 'account-1', '2026-12-09'), true);
  assert.equal(claimDailyReminder(host, 'account-1', '2026-12-09'), false);
  assert.equal(claimDailyReminder(host, 'account-2', '2026-12-09'), true);
  assert.equal(claimDailyReminder(host, 'account-1', '2026-12-10'), true);
});

test('splitSpeechChunks guards non-strings and splits long text into <=180-char sentence chunks', () => {
  assert.deepEqual(splitSpeechChunks(null), []);
  assert.deepEqual(splitSpeechChunks(undefined), []);
  assert.deepEqual(splitSpeechChunks(123), []);
  assert.deepEqual(splitSpeechChunks('   '), []);

  const longText = [
    'Keep your full hand centered in the camera frame so all twenty-one landmarks stay visible.',
    'Place a soft lamp in front of your desk rather than behind your shoulder.',
    'Hold each sign steady for about one second until the progress indicator fills completely.',
  ].join(' ');
  assert.ok(longText.length > 180);
  const chunks = splitSpeechChunks(longText, 180);
  assert.ok(chunks.length >= 2);
  for (const chunk of chunks) assert.ok(chunk.length <= 180, chunk);
  assert.equal(chunks.join(' '), longText);
});

test('speak chains long chunks, caches voices on voiceschanged, and only cancels when active', (t) => {
  const spoken = [];
  let cancelCalls = 0;
  let voicesChangedCb = null;
  let currentVoices = [];
  const synthesis = {
    speaking: false,
    pending: false,
    getVoices: () => currentVoices,
    addEventListener: (ev, fn) => { if (ev === 'voiceschanged') voicesChangedCb = fn; },
    cancel: () => { cancelCalls++; synthesis.speaking = false; synthesis.pending = false; },
    speak: (utt) => {
      spoken.push(utt);
      synthesis.speaking = true;
      utt.onstart?.();
    },
  };
  class FakeUtterance {
    constructor(text) { this.text = text; }
  }
  const oldWin = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { speechSynthesis: synthesis, SpeechSynthesisUtterance: FakeUtterance },
  });
  t.after(() => {
    cancelSpeech();
    if (oldWin) Object.defineProperty(globalThis, 'window', oldWin);
    else delete globalThis.window;
  });

  // Non-string input is ignored safely
  assert.doesNotThrow(() => speak(null, { locale: 'en-US' }));
  assert.equal(spoken.length, 0);

  let starts = 0, finishes = 0;
  const text = 'Sentence one is long enough to test sentence chunking properly for Chrome desktop speech synthesis. '
    + 'Sentence two makes the total length exceed one hundred and eighty characters cleanly. '
    + 'Sentence three wraps up the coaching instructions.';
  speak(text, { locale: 'en-US', rate: 1, start: () => starts++, finish: () => finishes++ });

  // Simulate async voiceschanged loading voices into cache
  currentVoices = [{ lang: 'en-US', name: 'US Voice' }];
  voicesChangedCb?.();

  assert.equal(starts, 1);
  assert.equal(finishes, 0);
  assert.equal(cancelCalls, 0);

  // Advance through all chunks
  while (spoken.length && finishes === 0) {
    const last = spoken[spoken.length - 1];
    synthesis.speaking = false;
    last.onend?.();
  }
  assert.ok(spoken.length >= 2);
  assert.equal(starts, 1);
  assert.equal(finishes, 1);

  // Starting new speech while idle should NOT call synthesis.cancel()
  speak('Hello again.', { locale: 'en-US', rate: 1 });
  assert.equal(cancelCalls, 0);
  assert.equal(spoken[spoken.length - 1].voice?.name, 'US Voice');

  // Cancelling while speaking DOES call synthesis.cancel()
  cancelSpeech();
  assert.equal(cancelCalls, 1);
});
