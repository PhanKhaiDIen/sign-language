import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { useEffect, useRef } from 'react';
import { AuthProvider } from './context/AuthContext';
import { GamificationProvider } from './context/GamificationContext';
import { HandPreferenceProvider } from './context/HandPreferenceContext';
import { VoiceProvider } from './context/VoiceContext';
import { I18nProvider, useI18n } from './i18n/I18nContext';
import { useSmoothScroll } from './motion/motion';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ProtectedRoute from './components/ProtectedRoute';
import AdminRoute from './components/AdminRoute';
import HomePage from './pages/HomePage';
import GuidePage from './pages/GuidePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import PracticePage from './pages/PracticePage';
import ProgressPage from './pages/ProgressPage';
import SignPredictor from './components/SignPredictor';
import SignCanvas from './components/SignCanvas';
import NotFoundPage from './pages/NotFoundPage';
import LearnPage from './pages/LearnPage';
import LessonPage from './pages/LessonPage';
import GoalPage from './pages/GoalPage';
import Coach from './components/Coach';
import './v2.css';
import './voice.css';

const TITLE_KEYS = {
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

function Shell() {
  const lenisRef = useSmoothScroll();
  const { pathname } = useLocation();
  const { t, lang } = useI18n();
  const mainRef = useRef(null);
  const firstRef = useRef(true);

  // Sang trang mới thì về đầu trang và đưa focus vào nội dung (trình đọc màn hình đọc trang mới)
  useEffect(() => {
    if (lenisRef.current) lenisRef.current.scrollTo(0, { immediate: true });
    else window.scrollTo(0, 0);
    if (firstRef.current) { firstRef.current = false; return; }
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname, lenisRef]);

  useEffect(() => {
    const key = pathname.startsWith('/learn/') ? 'v2.learn' : TITLE_KEYS[pathname] || 'meta.home';
    document.title = `${t(key)} · FingSpell`;
  }, [pathname, lang, t]);

  return (
    <>
      <Navbar />
      <main id="main" key={pathname} ref={mainRef} tabIndex={-1} style={{ outline: 'none' }}>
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
      </main>
      <Footer />
      <Coach />
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <I18nProvider>
        <HandPreferenceProvider>
          <BrowserRouter>
            <GamificationProvider><VoiceProvider><Shell /></VoiceProvider></GamificationProvider>
          </BrowserRouter>
        </HandPreferenceProvider>
      </I18nProvider>
    </AuthProvider>
  );
}
