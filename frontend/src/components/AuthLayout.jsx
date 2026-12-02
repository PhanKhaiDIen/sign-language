import { useRef } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { useDeal, useTilt } from '../motion/motion';
import { edgeClass } from '../utils/letters';
import './AuthLayout.css';

export default function AuthLayout({ title, lead, children }) {
  const { t } = useI18n();
  const scope = useRef(null);
  const stackRef = useRef(null);
  useDeal(scope);
  useTilt(stackRef, { max: 10, glare: false });

  return (
    <div className="page auth" ref={scope}>
      <div className="auth-side" data-deal>
        <div className="auth-stack" ref={stackRef} aria-hidden="true">
          {['A', 'S', 'L'].map((l, i) => (
            <div key={l} className={`auth-card card3d edge ${edgeClass(l)}`} style={{ '--i': i }}>
              {l}
            </div>
          ))}
        </div>
        <p className="auth-side-line">{t('auth.side')}</p>
      </div>

      <div className="auth-form paper card3d" data-deal>
        <h1>{title}</h1>
        <p className="auth-lead">{lead}</p>
        {children}
      </div>
    </div>
  );
}
