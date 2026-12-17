import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Info } from 'lucide-react';
import { loginUser } from '../services/api';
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

function isNewLearner(state, email) {
  if (!state?.registered || typeof state.registeredEmail !== 'string' || typeof email !== 'string') {
    return false;
  }
  const registered = state.registeredEmail.trim().toLowerCase();
  return Boolean(registered) && registered === email.trim().toLowerCase();
}

export default function LoginPage() {
  const location = useLocation();
  const [email, setEmail] = useState(() => location.state?.registeredEmail ?? '');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [invalidField, setInvalidField] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { user, login } = useAuth();
  const { t } = useI18n();

  const safeFrom = safeRedirect(location.state?.from);

  if (user) {
    const dest = isNewLearner(location.state, user.email) ? '/goal' : (safeFrom || '/learn');
    return <Navigate to={dest} replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setInvalidField('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !EMAIL_RE.test(cleanEmail)) {
      setInvalidField('email');
      setError(t('err.invalid400'));
      return;
    }
    if (!password || !password.trim()) {
      setInvalidField('password');
      setError(t('err.invalid400'));
      return;
    }

    setLoading(true);
    const at = centerOf(e.nativeEvent.submitter);
    try {
      const data = await loginUser(cleanEmail, password);
      const userEmail = data?.user?.email || cleanEmail;
      const dest = isNewLearner(location.state, userEmail) ? '/goal' : (safeFrom || '/learn');
      revealNavigate((to, options) => {
        login(data.user, data.token);
        navigate(to, options);
      }, dest, { replace: true }, at);
    } catch (err) {
      setError(errText(t, err, 'login'));
    } finally {
      setLoading(false);
    }
  }

  const reason = location.state?.reason;

  return (
    <AuthLayout photo="silence-headphones" title={t('auth.loginTitle')} lead={t('auth.loginLead')}>
      {location.state?.registered && (
        <p className="auth-ok" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>{t('auth.registered')}</span>
        </p>
      )}
      {!location.state?.registered && reason === 'authRequired' && (
        <p className="auth-info" role="status">
          <Info size={18} aria-hidden="true" />
          <span>{t('auth.requiredBanner')}</span>
        </p>
      )}
      {!location.state?.registered && reason === 'expired' && (
        <p className="auth-warn" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{t('auth.expiredBanner')}</span>
        </p>
      )}

      <form className="auth-fields" onSubmit={handleSubmit} noValidate>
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
              autoComplete="current-password"
              placeholder={t('auth.passwordPh')}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (invalidField === 'password') setInvalidField('');
              }}
              aria-invalid={invalidField === 'password' || undefined}
              required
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
        </label>

        {error && (
          <p className="error-note" role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}

        <button type="submit" className="pill pill-gold auth-submit" disabled={loading}>
          {loading ? t('auth.submittingLogin') : t('auth.submitLogin')}
        </button>
      </form>

      <p className="auth-alt">
        {t('auth.noAccount')}
        {safeFrom ? (
          <Link to="/register" state={{ from: safeFrom }}>{t('auth.toRegister')}</Link>
        ) : (
          <RevealLink to="/register">{t('auth.toRegister')}</RevealLink>
        )}
      </p>
    </AuthLayout>
  );
}
