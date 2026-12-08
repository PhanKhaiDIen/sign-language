import { ArrowRight } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import RevealLink from '../components/RevealLink';

// Đường dẫn không tồn tại: thay vì trang trống, nói rõ và đưa về trang chủ
export default function NotFoundPage() {
  const { t } = useI18n();
  return (
    <div className="page" style={{ minHeight: '60svh', display: 'grid', alignContent: 'center', gap: 18 }}>
      <p className="eyebrow">404</p>
      <h1 style={{ fontSize: 'clamp(44px, 6vw, 88px)', maxWidth: '16ch' }}>{t('notFound.title')}</h1>
      <p style={{ color: 'var(--on-ground-2)', fontSize: 18, maxWidth: '46ch' }}>{t('notFound.lead')}</p>
      <RevealLink to="/" className="pill pill-gold" style={{ width: 'fit-content', marginTop: 8 }}>
        {t('notFound.home')} <ArrowRight size={18} />
      </RevealLink>
    </div>
  );
}
