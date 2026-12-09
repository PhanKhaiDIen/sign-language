import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { registerUser } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { errText, useI18n } from '../i18n/I18nContext';
import AuthLayout from '../components/AuthLayout';
import RevealLink from '../components/RevealLink';
import { centerOf, revealNavigate } from '../motion/motion';

export default function RegisterPage() {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { t } = useI18n();
  const { user } = useAuth();

  if (user) return <Navigate to="/practice" replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    const at = centerOf(e.nativeEvent.submitter);
    try {
      await registerUser(username, email, password);
      revealNavigate(navigate, '/login', { state: { registered: true, registeredEmail: email } }, at);
    } catch (err) {
      setError(errText(t, err, 'register'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout photo="silence-door" title={t('auth.registerTitle')} lead={t('auth.registerLead')}>
      <form className="auth-fields" onSubmit={handleSubmit}>
        <label className="field">
          <span>{t('auth.username')}</span>
          <input type="text" autoComplete="nickname" placeholder={t('auth.usernamePh')}
            value={username} onChange={e => setUsername(e.target.value)} required />
        </label>
        <label className="field">
          <span>{t('auth.email')}</span>
          <input type="email" autoComplete="email" placeholder="name@example.com"
            value={email} onChange={e => setEmail(e.target.value)} required />
        </label>
        <label className="field">
          <span>{t('auth.password')}</span>
          <input type="password" autoComplete="new-password" placeholder={t('auth.passwordPh')}
            value={password} onChange={e => setPassword(e.target.value)} required minLength={6} />
        </label>
        {error && <p className="error-note" role="alert"><AlertCircle size={18} aria-hidden="true" /> {error}</p>}
        <button className="pill pill-gold auth-submit" disabled={loading}>
          {loading ? t('auth.submittingRegister') : t('auth.submitRegister')}
        </button>
      </form>
      <p className="auth-alt">{t('auth.hasAccount')}<RevealLink to="/login">{t('auth.toLogin')}</RevealLink></p>
    </AuthLayout>
  );
}
