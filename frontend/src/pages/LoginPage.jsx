import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { loginUser } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { errText, useI18n } from '../i18n/I18nContext';
import AuthLayout from '../components/AuthLayout';
import RevealLink from '../components/RevealLink';
import { centerOf, revealNavigate } from '../motion/motion';

export default function LoginPage() {
  const location = useLocation();
  const [email, setEmail] = useState(() => location.state?.registeredEmail ?? '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { user, login } = useAuth();
  const { t } = useI18n();
  // Người vừa đăng ký (state từ RegisterPage) đi tới chọn mục tiêu ngày; Navigate này cũng chạy ngay sau khi login() nên phải cùng đích.
  if (user) return <Navigate to={location.state?.registered ? '/goal' : '/practice'} replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    const at = centerOf(e.nativeEvent.submitter);
    try {
      const data = await loginUser(email, password);
      const newLearner = location.state?.registeredEmail?.trim().toLowerCase() === email.trim().toLowerCase();
      revealNavigate((to, options) => {
        login(data.user, data.token);
        navigate(to, options);
      }, newLearner ? '/goal' : '/practice', { replace: true }, at);
    } catch (err) {
      setError(errText(t, err, 'login'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout photo="silence-headphones" title={t('auth.loginTitle')} lead={t('auth.loginLead')}>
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
        <button className="pill pill-gold auth-submit" disabled={loading}>
          {loading ? t('auth.submittingLogin') : t('auth.submitLogin')}
        </button>
      </form>
      <p className="auth-alt">{t('auth.noAccount')}<RevealLink to="/register">{t('auth.toRegister')}</RevealLink></p>
    </AuthLayout>
  );
}
