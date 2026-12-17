import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { MessageCircle, Send, Sparkles, Volume2, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useVoice } from '../context/VoiceContext';
import { useI18n } from '../i18n/I18nContext';
import { COACH_STRINGS } from '../i18n/coachStrings';
import { fetchPracticeStats, sendChat } from '../services/api';
import { LETTERS } from '../utils/handFeatures';
import './Coach.css';

const HISTORY_LIMIT = 12;
const MESSAGE_LIMIT = 1000;

async function getWeakLetters(token) {
  if (!token) return [];
  const stats = await fetchPracticeStats(token).catch(() => null);
  return (stats?.byLabel ?? [])
    .filter(({ targetLabel, accuracy, attempts }) =>
      LETTERS.includes(targetLabel) && attempts > 0 && (accuracy < 80 || attempts < 3))
    .slice(0, 6)
    .map(({ targetLabel }) => targetLabel);
}

function CoachConversation({ token }) {
  const { t, lang } = useI18n();
  const { available, read, stop } = useVoice();
  const { pathname, search } = useLocation();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState('');
  const [error, setError] = useState(null);
  const launcher = useRef(null);
  const closeButton = useRef(null);
  const inputRef = useRef(null);
  const transcript = useRef(null);
  const inFlight = useRef(false);
  const active = useRef(false);
  const panelId = useId();
  const headingId = useId();
  const inputId = useId();

  const starterPrompts = COACH_STRINGS[lang]?.prompts ?? COACH_STRINGS.en.prompts;

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  const close = useCallback(() => {
    stop();
    setOpen(false);
    launcher.current?.focus();
  }, [stop]);

  useEffect(() => {
    if (!open) return;
    if (token) inputRef.current?.focus();
    else closeButton.current?.focus();

    function handleEscape(event) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      close();
    }
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [open, close, token]);

  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [open, messages, pending, error]);

  const sendMessage = useCallback(async (rawText) => {
    const content = rawText.trim();
    if (!token || !content || inFlight.current) return;

    stop();
    inFlight.current = true;
    setPending(content);
    setDraft('');
    setError(null);
    const next = [...messages, { role: 'user', content }];
    try {
      const weakLetters = await getWeakLetters(token);
      if (!active.current) return;
      const history = next.slice(-(HISTORY_LIMIT - 1))
        .map(message => ({ ...message, content: message.content.slice(0, MESSAGE_LIMIT) }));
      const { reply } = await sendChat({ messages: history, context: { page: pathname, lang, weakLetters } }, token);
      if (typeof reply !== 'string' || !reply.trim()) throw new Error();
      setMessages([...next, { role: 'assistant', content: reply }].slice(-HISTORY_LIMIT));
    } catch (err) {
      setDraft(content);
      const errors = {
        chat_unavailable: 'unavailable',
        chat_invalid_request: 'invalid',
        chat_quota_exceeded: 'quota',
      };
      setError(errors[err?.message] ?? (err?.status === 429 ? 'rate' : 'failed'));
    } finally {
      inFlight.current = false;
      setPending('');
    }
  }, [token, stop, messages, pathname, lang]);

  function submit(event) {
    event.preventDefault();
    sendMessage(draft);
  }

  return (
    <aside className="coach" aria-label={t('coach.title')}>
      {open && (
        <section className="coach-panel" id={panelId} aria-labelledby={headingId}>
          <header className="coach-header">
            <div className="coach-title-wrap">
              <span className="coach-avatar" aria-hidden="true"><Sparkles size={16} /></span>
              <h2 id={headingId}>{t('coach.title')}</h2>
            </div>
            <button
              className="coach-icon coach-close"
              type="button"
              ref={closeButton}
              onClick={close}
              aria-label={t('coach.close')}
            >
              <X size={19} aria-hidden="true" />
            </button>
          </header>

          {token ? (
            <div className="coach-scroll" ref={transcript} data-lenis-prevent>
              <p className="coach-intro">{t('coach.intro')}</p>
              {messages.length === 0 && !pending && (
                <div className="coach-prompts">
                  {starterPrompts.map(prompt => (
                    <button
                      key={prompt}
                      type="button"
                      className="coach-chip"
                      onClick={() => sendMessage(prompt)}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}
              <div className="coach-log" role="log" aria-live="polite" aria-label={t('coach.transcript')} tabIndex={0}>
                {messages.map(({ role, content }, index) => (
                  <div className={`coach-message coach-message--${role}`} key={index}>
                    <span className="coach-speaker">{t(role === 'user' ? 'coach.you' : 'coach.title')}</span>
                    <p>{content}</p>
                    {role === 'assistant' && available && (
                      <button
                        type="button"
                        className="coach-read btn btn-ghost btn-sm"
                        onClick={() => read(content)}
                        aria-label={t('voice.readReply')}
                        title={t('voice.readReply')}
                      >
                        <Volume2 size={15} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {pending && (
                <div className="coach-message coach-message--user coach-pending">
                  <span className="coach-speaker">{t('coach.you')}</span>
                  <p>{pending}</p>
                </div>
              )}
              <p className="coach-status" role="status">{pending && t('coach.thinking')}</p>
              {error && <p className="coach-error" role="alert">{t(`coach.${error}`)}</p>}
            </div>
          ) : (
            <div className="coach-scroll coach-guest">
              <p>{t('coach.signIn')}</p>
              <Link
                className="btn btn-sun"
                to="/login"
                state={{ from: `${pathname}${search}` }}
                onClick={close}
              >
                {t('nav.login')}
              </Link>
            </div>
          )}

          {token && (
            <form className="coach-form" onSubmit={submit}>
              <label htmlFor={inputId} className="visually-hidden">{t('coach.input')}</label>
              <input
                ref={inputRef}
                id={inputId}
                placeholder={t('coach.placeholder')}
                value={draft}
                maxLength={MESSAGE_LIMIT}
                onChange={event => setDraft(event.target.value)}
                readOnly={Boolean(pending)}
                required
              />
              <button
                type="submit"
                className="coach-icon pill pill-gold"
                aria-label={t('coach.send')}
                disabled={!draft.trim() || Boolean(pending)}
              >
                <Send size={17} aria-hidden="true" />
              </button>
            </form>
          )}
        </section>
      )}

      <button
        ref={launcher}
        type="button"
        className="coach-launcher pill pill-gold"
        aria-label={t(open ? 'coach.close' : 'coach.open')}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => open ? close() : setOpen(true)}
      >
        {open ? <X size={20} aria-hidden="true" /> : <MessageCircle size={20} aria-hidden="true" />}
        <span className="coach-launcher-label">{t('coach.title')}</span>
      </button>
    </aside>
  );
}

export default function Coach() {
  const { token } = useAuth();
  return <CoachConversation key={token} token={token} />;
}
