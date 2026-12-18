import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Flame, Hand, LogOut, Menu, Moon, Sun, X } from 'lucide-react';
import { useGamification } from '../context/GamificationContext';
import { useAuth } from '../context/AuthContext';
import { useHandPreference } from '../context/HandPreferenceContext';
import { useI18n } from '../i18n/I18nContext';
import { USE_MOCK } from '../services/api';
import RevealLink from './RevealLink';
import DailyVoiceReminder from './DailyVoiceReminder';
import './Navbar.css';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { t, lang, setLang } = useI18n();
  const { isLeft, toggleHand } = useHandPreference();
  const navigate = useNavigate();
  const { summary, loading, error, refresh } = useGamification();
  // Trang học theo chế độ Sáng/Tối; trang chủ và đăng nhập/đăng ký là cảnh ảnh tràn viền: thanh điều hướng nổi trên ảnh
  const { pathname } = useLocation();
  const onPhoto = ['/', '/login', '/register'].includes(pathname);
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark');
  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    if (next) document.documentElement.dataset.theme = 'dark';
    else delete document.documentElement.dataset.theme;
    try { localStorage.setItem('theme', next ? 'dark' : 'light'); } catch { /* trình duyệt chặn lưu: vẫn đổi trong phiên này */ }
  };
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const links = [
    { to: '/learn', label: t('v2.learn') },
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
    <header className={`nav ${scrolled ? 'is-scrolled' : ''} nav-ed ${onPhoto ? 'nav-float' : ''}`}>
      <a href="#main" className="visually-hidden skip-link">{t('nav.skip')}</a>
      <div className="nav-inner">
        <Link to="/" className="nav-logo" onClick={() => setOpen(false)}>
          <span className="nav-mark" aria-hidden="true" />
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

          {user && (summary ? (
            <Link to="/goal" className="nav-hud" onClick={() => setOpen(false)} title={t('v2.goalTitle')}
              aria-label={[t('v2.streak', { n: summary.streak.current }), t('v2.level', { n: summary.level }),
                t('v2.xp', { n: summary.xp }), t('v2.daily', { xp: summary.dailyGoal.todayXp, target: summary.dailyGoal.target })].join(' · ')}>
              <span className="hud-chip hud-streak" aria-hidden="true"><Flame size={15} />{summary.streak.current}</span>
              <span className="hud-chip" aria-hidden="true">{t('v2.level', { n: summary.level })} · {t('v2.xp', { n: summary.xp })}</span>
              <span className="hud-chip hud-goal" aria-hidden="true">
                {summary.dailyGoal.todayXp}/{summary.dailyGoal.target}
                <progress max={summary.dailyGoal.target} value={Math.min(summary.dailyGoal.todayXp, summary.dailyGoal.target)} />
              </span>
            </Link>
          ) : error ? <button className="btn" onClick={refresh}>{t('learn.retry')}</button>
            : loading && <span role="status">{t('common.loading')}</span>)}
          <div className="nav-tools">
            <button type="button" className={`nav-icon ${isLeft ? 'is-left-hand' : ''}`} onClick={toggleHand} aria-pressed={isLeft}
              aria-label={`${t('nav.handToggle')}: ${t(isLeft ? 'nav.handLeft' : 'nav.handRight')}`}
              title={t(isLeft ? 'nav.handLeft' : 'nav.handRight')}>
              <Hand size={18} aria-hidden="true" />
            </button>
            <button type="button" className="nav-icon" onClick={toggleTheme} aria-pressed={dark}
              aria-label={t(dark ? 'nav.themeLight' : 'nav.themeDark')} title={t(dark ? 'nav.themeLight' : 'nav.themeDark')}>
              {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
            </button>
            <div className="nav-lang" role="group" aria-label={t('nav.lang')}>
              {['en', 'vi'].map(code => (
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
                <RevealLink to="/login" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>{t('nav.login')}</RevealLink>
                <RevealLink to="/register" className="btn btn-sm" onClick={() => setOpen(false)}>{t('nav.register')}</RevealLink>
              </div>
            )}
          </div>
        </div>
      </div>
      <DailyVoiceReminder />
    </header>
  );
}
