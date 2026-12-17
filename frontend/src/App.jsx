import { lazy, Suspense, useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { GamificationProvider } from './context/GamificationContext';
import { HandPreferenceProvider } from './context/HandPreferenceContext';
import { VoiceProvider } from './context/VoiceContext';
import { I18nProvider, useI18n } from './i18n/I18nContext';
import { refreshScrollTriggers, useSmoothScroll } from './motion/motion';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import DailyVoiceReminder from './components/DailyVoiceReminder';
import ProtectedRoute from './components/ProtectedRoute';
import AdminRoute from './components/AdminRoute';
import Coach from './components/Coach';
import './v2.css';
import './voice.css';

const HomePage = lazy(() => import('./pages/HomePage'));
const GuidePage = lazy(() => import('./pages/GuidePage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const PracticePage = lazy(() => import('./pages/PracticePage'));
const ProgressPage = lazy(() => import('./pages/ProgressPage'));
const SignPredictor = lazy(() => import('./components/SignPredictor'));
const SignCanvas = lazy(() => import('./components/SignCanvas'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const LearnPage = lazy(() => import('./pages/LearnPage'));
const LessonPage = lazy(() => import('./pages/LessonPage'));
const GoalPage = lazy(() => import('./pages/GoalPage'));

const TITLE_KEYS = {
  '/': 'meta.home',
  '/guide': 'nav.guide',
  '/practice': 'nav.practice',
  '/predictor': 'nav.predictor',
  '/progress': 'nav.progress',
  '/canvas': 'nav.canvas',
  '/login': 'nav.login',
  '/register': 'nav.register',
  '/learn': 'v2.learn',
  '/goal': 'v2.goalTitle',
};

function RouteFallback() {
  const { t } = useI18n();
  return <div className="route-fallback" role="status">{t('common.loading')}</div>;
}

function Shell() {
  const lenisRef = useSmoothScroll();
  const { pathname } = useLocation();
  const { t, lang } = useI18n();
  const mainRef = useRef(null);
  const firstRef = useRef(true);

  useEffect(() => {
    if (lenisRef.current) lenisRef.current.scrollTo(0, { immediate: true });
    else window.scrollTo(0, 0);
    const raf = window.requestAnimationFrame(() => refreshScrollTriggers());
    if (firstRef.current) {
      firstRef.current = false;
      return () => window.cancelAnimationFrame(raf);
    }
    mainRef.current?.focus({ preventScroll: true });
    return () => window.cancelAnimationFrame(raf);
  }, [pathname, lenisRef]);

  useEffect(() => {
    const key = pathname.startsWith('/learn/')
      ? 'v2.learn'
      : TITLE_KEYS[pathname] || 'notFound.title';
    document.title = `${t(key)} · FingSpell`;
  }, [pathname, lang, t]);

  const isAuthPage = ['/login', '/register'].includes(pathname);

  return (
    <>
      <Navbar />
      {!isAuthPage && <DailyVoiceReminder />}
      <main id="main" ref={mainRef} tabIndex={-1} style={{ outline: 'none' }}>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/guide" element={<GuidePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/predictor" element={<SignPredictor />} />
            <Route path="/practice" element={<ProtectedRoute><PracticePage /></ProtectedRoute>} />
            <Route path="/progress" element={<ProtectedRoute><ProgressPage /></ProtectedRoute>} />
            <Route path="/learn" element={<ProtectedRoute><LearnPage /></ProtectedRoute>} />
            <Route path="/learn/:lessonId" element={<ProtectedRoute><LessonPage /></ProtectedRoute>} />
            <Route path="/goal" element={<ProtectedRoute><GoalPage /></ProtectedRoute>} />
            <Route path="/canvas" element={<AdminRoute><SignCanvas /></AdminRoute>} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
      {!isAuthPage && <Coach />}
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <I18nProvider>
        <HandPreferenceProvider>
          <BrowserRouter>
            <GamificationProvider>
              <VoiceProvider>
                <Shell />
              </VoiceProvider>
            </GamificationProvider>
          </BrowserRouter>
        </HandPreferenceProvider>
      </I18nProvider>
    </AuthProvider>
  );
}
