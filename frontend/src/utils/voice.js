export const DEFAULT_VOICE = { enabled: false, rate: 0.9 };
const MAX_CHUNK_CHARS = 180;

export function speechAvailable() {
  return typeof window !== 'undefined' && Boolean(window.speechSynthesis)
    && typeof window.SpeechSynthesisUtterance === 'function';
}

let cachedVoices = [];
let boundSynthesis = null;

function refreshVoices(synthesis) {
  try {
    const live = synthesis?.getVoices?.();
    if (Array.isArray(live) && live.length) cachedVoices = live;
  } catch { /* Keep previous cached voices. */ }
  return cachedVoices;
}

function getCachedVoices(synthesis) {
  if (synthesis && boundSynthesis !== synthesis) {
    boundSynthesis = synthesis;
    cachedVoices = [];
    synthesis.addEventListener?.('voiceschanged', () => refreshVoices(synthesis));
  }
  return refreshVoices(synthesis);
}

export function selectVoice(voices, locale) {
  if (!Array.isArray(voices) || typeof locale !== 'string' || !locale) return undefined;
  const tag = locale.toLowerCase();
  const language = tag.split('-')[0];
  return voices.find(voice => voice?.lang?.toLowerCase() === tag)
    ?? voices.find(voice => voice?.lang?.toLowerCase().split('-')[0] === language);
}

function splitLongPiece(piece, maxLen) {
  if (piece.length <= maxLen) return [piece];
  const out = [];
  let remaining = piece;
  while (remaining.length > maxLen) {
    let cut = remaining.lastIndexOf(' ', maxLen);
    if (cut <= 0) cut = maxLen;
    out.push(remaining.slice(0, cut).trim());
    remaining = remaining.slice(cut).trim();
  }
  if (remaining) out.push(remaining);
  return out.filter(Boolean);
}

// Chia văn bản dài (>180 ký tự) theo câu để tránh lỗi Chrome desktop im bặt sau ~15 giây đọc.
export function splitSpeechChunks(text, maxLen = MAX_CHUNK_CHARS) {
  if (typeof text !== 'string') return [];
  const clean = text.trim().replace(/\s+/g, ' ');
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const sentences = clean.split(/(?<=[.!?…。！？])\s+/u).filter(Boolean);
  const chunks = [];
  let current = '';

  const flush = () => {
    if (current) {
      chunks.push(current);
      current = '';
    }
  };

  for (const sentence of sentences) {
    if (sentence.length > maxLen) {
      flush();
      const clauses = sentence.split(/(?<=[,;:])\s+/u).filter(Boolean);
      for (const clause of clauses) {
        if (clause.length > maxLen) {
          flush();
          chunks.push(...splitLongPiece(clause, maxLen));
        } else if (!current) {
          current = clause;
        } else if (current.length + 1 + clause.length <= maxLen) {
          current = `${current} ${clause}`;
        } else {
          flush();
          current = clause;
        }
      }
      continue;
    }

    if (!current) {
      current = sentence;
    } else if (current.length + 1 + sentence.length <= maxLen) {
      current = `${current} ${sentence}`;
    } else {
      flush();
      current = sentence;
    }
  }
  flush();
  return chunks;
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
  if (speechAvailable()) {
    const synthesis = window.speechSynthesis;
    if (synthesis.speaking || synthesis.pending) synthesis.cancel();
  }
  finish?.();
}

export function speak(text, { owner, locale, rate, start, finish } = {}) {
  if (!speechAvailable() || typeof text !== 'string' || !text.trim()) return;
  const chunks = splitSpeechChunks(text, MAX_CHUNK_CHARS);
  if (!chunks.length) return;

  cancelSpeech();
  const synthesis = window.speechSynthesis;
  const voice = selectVoice(getCachedVoices(synthesis), locale);
  const session = { owner, finish, started: false };
  active = session;

  function speakChunk(index) {
    if (active !== session) return;
    if (index >= chunks.length) {
      active = undefined;
      finish?.();
      return;
    }
    const utterance = new window.SpeechSynthesisUtterance(chunks[index]);
    if (locale) utterance.lang = locale;
    if (typeof rate === 'number' && Number.isFinite(rate)) utterance.rate = rate;
    if (voice) utterance.voice = voice;

    utterance.onstart = () => {
      if (active === session && !session.started) {
        session.started = true;
        start?.();
      }
    };
    utterance.onend = () => {
      if (active === session) speakChunk(index + 1);
    };
    utterance.onerror = () => {
      if (active !== session) return;
      active = undefined;
      finish?.();
    };
    try {
      synthesis.speak(utterance);
    } catch {
      if (active === session) {
        active = undefined;
        finish?.();
      }
    }
  }

  speakChunk(0);
}
