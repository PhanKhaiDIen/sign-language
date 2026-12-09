import assert from 'node:assert/strict';
import test from 'node:test';
import { claimDailyReminder, selectVoice } from './voice.js';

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
