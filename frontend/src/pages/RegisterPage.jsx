import { useId, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { loginUser, registerUser } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { errText, useI18n } from '../i18n/I18nContext';
import AuthLayout from '../components/AuthLayout';
import RevealLink from '../components/RevealLink';
import { centerOf, revealNavigate } from '../motion/motion';

const EMAIL_RE = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;

function safeRedirect(from) {
  if (typeof from !== 'string') return null;
  if (!from.startsWith('/') || from.startsWith('//') || from.startsWith('/\\')) return null;
  if (from === '/login' || from.startsWith('/login?') || from === '/register' || from.startsWith('/register?')) {
    return null;
  }
  return from;
}

export default function RegisterPage() {
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [invalidField, setInvalidField] = useState('');
  const [loading, setLoading] = useState(false);
  const [redirectTo, setRedirectTo] = useState(null);
  const pwHintId = useId();
  const navigate = useNavigate();
  const { t } = useI18n();
  const { user, login } = useAuth();

  const safeFrom = safeRedirect(location.state?.from);

  if (user) {
    return <Navigate to={redirectTo || safeFrom || '/learn'} replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setInvalidField('');

    const cleanUsername = username.trim();
    const cleanEmail = email.trim();
    if (!cleanUsername) {
      setInvalidField('username');
      setError(t('err.invalid400'));
      return;
    }
    if (!cleanEmail || !EMAIL_RE.test(cleanEmail)) {
      setInvalidField('email');
      setError(t('err.invalid400'));
      return;
    }
    if (!password || !password.trim() || password.length < 8) {
      setInvalidField('password');
      setError(t('auth.passwordWeak'));
      return;
    }

    setLoading(true);
    const at = centerOf(e.nativeEvent.submitter);
    try {
      await registerUser(cleanUsername, cleanEmail, password);
      try {
        const data = await loginUser(cleanEmail, password);
        revealNavigate((to, options) => {
          setRedirectTo(to);
          login(data.user, data.token);
          navigate(to, options);
        }, '/goal', { replace: true }, at);
      } catch {
        revealNavigate(
          navigate,
          '/login',
          {
            replace: true,
            state: {
              registered: true,
              registeredEmail: cleanEmail,
              ...(safeFrom ? { from: safeFrom } : {}),
            },
          },
          at,
        );
      }
    } catch (err) {
      setError(errText(t, err, 'register'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout photo="silence-door" title={t('auth.registerTitle')} lead={t('auth.registerLead')}>
      <form className="auth-fields" onSubmit={handleSubmit} noValidate>
        <label className="field">
          <span>{t('auth.username')}</span>
          <input
            type="text"
            autoComplete="nickname"
            placeholder={t('auth.usernamePh')}
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              if (invalidField === 'username') setInvalidField('');
            }}
            aria-invalid={invalidField === 'username' || undefined}
            required
          />
        </label>

        <label className="field">
          <span>{t('auth.email')}</span>
          <input
            type="email"
            autoComplete="email"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (invalidField === 'email') setInvalidField('');
            }}
            aria-invalid={invalidField === 'email' || undefined}
            required
          />
        </label>

        <label className="field">
          <span>{t('auth.password')}</span>
          <span className="field-pw">
            <input
              type={showPw ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder={t('auth.passwordPh')}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (invalidField === 'password') setInvalidField('');
              }}
              aria-describedby={pwHintId}
              aria-invalid={invalidField === 'password' || undefined}
              required
              minLength={8}
            />
            <button
              type="button"
              className="field-pw-toggle"
              onClick={() => setShowPw((s) => !s)}
              aria-label={t(showPw ? 'auth.hidePassword' : 'auth.showPassword')}
              aria-pressed={showPw}
            >
              {showPw ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </span>
          <small id={pwHintId} className="field-hint">{t('auth.passwordRule')}</small>
        </label>

        {error && (
          <p className="error-note" role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}

        <button type="submit" className="pill pill-gold auth-submit" disabled={loading}>
          {loading ? t('auth.submittingRegister') : t('auth.submitRegister')}
        </button>
      </form>

      <p className="auth-alt">
        {t('auth.hasAccount')}
        {safeFrom ? (
          <Link to="/login" state={{ from: safeFrom }}>{t('auth.toLogin')}</Link>
        ) : (
          <RevealLink to="/login">{t('auth.toLogin')}</RevealLink>
        )}
      </p>
    </AuthLayout>
  );
}
