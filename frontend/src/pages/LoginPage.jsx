import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { loginUser } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { errText, useI18n } from '../i18n/I18nContext';
import AuthLayout from '../components/AuthLayout';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, login } = useAuth();
  const { t } = useI18n();

  if (user) return <Navigate to="/practice" replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await loginUser(email, password);
      login(data.user, data.token);
      navigate('/practice');
    } catch (err) {
      setError(errText(t, err, 'login'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout title={t('auth.loginTitle')} lead={t('auth.loginLead')}>
      {location.state?.registered && (
        <p className="auth-ok"><CheckCircle2 size={18} aria-hidden="true" /> {t('auth.registered')}</p>
      )}
      <form className="auth-fields" onSubmit={handleSubmit}>
        <label className="field">
          <span>{t('auth.email')}</span>
          <input type="email" autoComplete="email" placeholder="name@example.com"
            value={email} onChange={e => setEmail(e.target.value)} required />
        </label>
        <label className="field">
          <span>{t('auth.password')}</span>
          <input type="password" autoComplete="current-password"
            value={password} onChange={e => setPassword(e.target.value)} required />
        </label>
        {error && <p className="error-note" role="alert"><AlertCircle size={18} aria-hidden="true" /> {error}</p>}
        <button className="btn btn-ink auth-submit" disabled={loading}>
          {loading ? t('auth.submittingLogin') : t('auth.submitLogin')}
        </button>
      </form>
      <p className="auth-alt">{t('auth.noAccount')}<Link to="/register">{t('auth.toRegister')}</Link></p>
    </AuthLayout>
  );
}
