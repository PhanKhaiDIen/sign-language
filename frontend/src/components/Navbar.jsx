import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { USE_MOCK } from '../services/api';
import './Navbar.css';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { t, lang, setLang } = useI18n();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const links = [
    { to: '/predictor', label: t('nav.predictor') },
    { to: '/practice', label: t('nav.practice') },
    { to: '/progress', label: t('nav.progress') },
    { to: '/guide', label: t('nav.guide') },
    ...(user?.role === 'admin' ? [{ to: '/canvas', label: t('nav.canvas') }] : []),
  ];

  function handleLogout() {
    logout();
    setOpen(false);
    navigate('/login');
  }

  return (
    <header className={`nav ${scrolled ? 'is-scrolled' : ''}`}>
      <a href="#main" className="visually-hidden skip-link">{t('nav.skip')}</a>
      <div className="nav-inner">
        <Link to="/" className="nav-logo" onClick={() => setOpen(false)}>
          <span className="nav-logo-card" aria-hidden="true"><b>F</b></span>
          <span className="nav-logo-word">FingSpell</span>
          {USE_MOCK && import.meta.env.DEV && <span className="nav-mock" title={t('nav.mockTitle')}>MOCK</span>}
        </Link>

        <button
          className="nav-toggle"
          aria-label={t('nav.menu')}
          aria-expanded={open}
          onClick={() => setOpen(o => !o)}
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>

        <div className={`nav-panel ${open ? 'is-open' : ''}`}>
          <nav className="nav-links" aria-label={t('nav.primary')}>
            {links.map(l => (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) => `nav-tab ${isActive ? 'is-active' : ''}`}
                onClick={() => setOpen(false)}
              >
                {l.label}
              </NavLink>
            ))}
          </nav>

          <div className="nav-tools">
            <div className="nav-lang" role="group" aria-label={t('nav.lang')}>
              {['vi', 'en'].map(code => (
                <button
                  key={code}
                  className={lang === code ? 'is-on' : ''}
                  aria-pressed={lang === code}
                  onClick={() => setLang(code)}
                >
                  {code.toUpperCase()}
                </button>
              ))}
            </div>

            {user ? (
              <div className="nav-user">
                <span className="nav-avatar" aria-hidden="true">{user.username?.[0]?.toUpperCase()}</span>
                <span className="nav-name">{user.username}</span>
                <button className="nav-icon" onClick={handleLogout} aria-label={t('nav.logout')} title={t('nav.logout')}>
                  <LogOut size={18} />
                </button>
              </div>
            ) : (
              <div className="nav-auth">
                <Link to="/login" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>{t('nav.login')}</Link>
                <Link to="/register" className="btn btn-sm" onClick={() => setOpen(false)}>{t('nav.register')}</Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
