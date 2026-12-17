import { useI18n } from '../i18n/I18nContext';
import './AuthLayout.css';

// Full-bleed editorial auth layout with lightweight pure-CSS ambient glow overlays
export default function AuthLayout({ title, lead, photo, children }) {
  const { t } = useI18n();

  return (
    <div className={`auth-ed auth-ed--${photo}`}>
      <img className="auth-photo" src={`/images/edition/${photo}.webp`} alt="" />
      <span className="auth-aurora" aria-hidden="true" />
      <span className="auth-glow" aria-hidden="true" />
      {photo === 'silence-headphones' && (
        <span className="auth-rings" aria-hidden="true"><i /><i /><i /></span>
      )}

      <div className="auth-copy">
        <p className="eyebrow">{t('home.heroEyebrow')}</p>
        <p className="auth-line">{t('auth.side')}</p>
      </div>

      <div className="auth-card">
        <span className="auth-mark" aria-hidden="true" />
        <h1>{title}</h1>
        <p className="auth-lead">{lead}</p>
        {children}
      </div>
    </div>
  );
}
