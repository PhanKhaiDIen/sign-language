import { Link } from 'react-router-dom';
import { Mail, Phone } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { USE_MOCK } from '../services/api';
import './Footer.css';

function GithubIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.09 3.29 9.41 7.86 10.94.58.11.79-.25.79-.56 0-.28-.01-1.03-.02-2.02-3.2.7-3.88-1.54-3.88-1.54-.53-1.34-1.28-1.7-1.28-1.7-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.72-1.55-2.55-.29-5.23-1.27-5.23-5.65 0-1.25.45-2.27 1.18-3.07-.12-.29-.51-1.47.11-3.06 0 0 .97-.31 3.18 1.17a11.03 11.03 0 015.8 0c2.2-1.48 3.17-1.17 3.17-1.17.63 1.59.24 2.77.12 3.06.73.8 1.18 1.82 1.18 3.07 0 4.39-2.69 5.36-5.25 5.64.41.36.77 1.08.77 2.18 0 1.57-.02 2.84-.02 3.23 0 .31.21.68.8.56A11.5 11.5 0 0023.5 12C23.5 5.65 18.35.5 12 .5z" />
    </svg>
  );
}

function FacebookIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
    </svg>
  );
}

export default function Footer() {
  const { t } = useI18n();
  const year = new Date().getFullYear();

  return (
    <footer className="foot">
      <div className="foot-inner">
        <div className="foot-brand">
          <p className="foot-word">
            <span className="foot-mark" aria-hidden="true" />
            FingSpell
          </p>
          <p className="foot-about">{t('footer.about')}</p>
          <p className="foot-by">{t('footer.by')}</p>
          {USE_MOCK && <p className="footer-demo">{t('footer.demo')}</p>}
        </div>

        <div className="foot-col">
          <p className="foot-h">{t('footer.app')}</p>
          <Link to="/learn">{t('v2.learn')}</Link>
          <Link to="/predictor">{t('nav.predictor')}</Link>
          <Link to="/practice">{t('nav.practice')}</Link>
          <Link to="/progress">{t('nav.progress')}</Link>
          <Link to="/guide">{t('nav.guide')}</Link>
        </div>

        <div className="foot-col">
          <p className="foot-h">{t('footer.contact')}</p>
          <a href="tel:+84332605243"><Phone size={16} aria-hidden="true" /> 0332 605 243</a>
          <a href="mailto:phankhaidien252@gmail.com"><Mail size={16} aria-hidden="true" /> phankhaidien252@gmail.com</a>
          <a href="https://github.com/PhanKhaiDIen/sign-language" target="_blank" rel="noopener noreferrer">
            <GithubIcon /> {t('footer.source')}
          </a>
          <a href="https://www.facebook.com/khaidien.phan/" target="_blank" rel="noopener noreferrer">
            <FacebookIcon /> Facebook
          </a>
        </div>
      </div>
      <div className="foot-base">
        <span>© {year} Phan Khải Điền. {t('footer.rights')}</span>
      </div>
    </footer>
  );
}
