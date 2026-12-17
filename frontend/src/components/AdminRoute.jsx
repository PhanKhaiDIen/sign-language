import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/I18nContext';

export default function AdminRoute({ children }) {
  const { user, token } = useAuth();
  const { t } = useI18n();
  const location = useLocation();

  if (!token) {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to="/login" replace state={{ from, reason: 'authRequired' }} />;
  }

  if (user?.role !== 'admin') {
    return (
      <div className="page">
        <section className="paper admin-gate" role="alert">
          <ShieldAlert size={42} aria-hidden="true" />
          <h1>{t('nav.adminOnly')}</h1>
          <p>{t('nav.adminOnlyLead')}</p>
          <Link to="/" className="btn btn-sun">{t('nav.backHome')}</Link>
        </section>
      </div>
    );
  }

  return children;
}
