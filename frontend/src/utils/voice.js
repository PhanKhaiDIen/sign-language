export const DEFAULT_VOICE = { enabled: false, rate: 0.9 };

export function speechAvailable() {
  return typeof window !== 'undefined' && Boolean(window.speechSynthesis)
    && typeof window.SpeechSynthesisUtterance === 'function';
}

export function selectVoice(voices, locale) {
  const tag = locale.toLowerCase();
  const language = tag.split('-')[0];
  return voices.find(voice => voice.lang.toLowerCase() === tag)
    ?? voices.find(voice => voice.lang.toLowerCase().split('-')[0] === language);
}

export function claimDailyReminder(host, key, day) {
  try {
    const storage = host.localStorage;
    if (storage.getItem(key) === day) return false;
    storage.setItem(key, day);
  } catch {
    // The caller still guards repeat attempts within this app session.
  }
  return true;
}

let active;

export function cancelSpeech(owner) {
  if (!active || (owner && active.owner !== owner)) return;
  const { finish } = active;
  active = undefined;
  window.speechSynthesis.cancel();
  finish?.();
}

export function speak(text, { owner, locale, rate, start, finish }) {
  if (!speechAvailable() || !text.trim()) return;
  cancelSpeech();
  const synthesis = window.speechSynthesis;
  const utterance = new window.SpeechSynthesisUtterance(text);
  utterance.lang = locale;
  utterance.rate = rate;
  const voice = selectVoice(synthesis.getVoices(), locale);
  if (voice) utterance.voice = voice;
  function done() {
    if (active?.utterance !== utterance) return;
    active = undefined;
    finish?.();
  }
  utterance.onend = done;
  utterance.onerror = done;
  utterance.onstart = () => {
    if (active?.utterance === utterance) start?.();
  };
  active = { utterance, owner, finish };
  try {
    synthesis.speak(utterance);
  } catch {
    done();
  }
}
