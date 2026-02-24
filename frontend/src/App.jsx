import { useEffect, useLayoutEffect, useState, useRef } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useTelegram } from './hooks/useTelegram';
import { getMe } from './api';

// Pages
import HomePage from './pages/HomePage';
import CountryPage from './pages/CountryPage';
import CityPage from './pages/CityPage';
import PlacePage from './pages/PlacePage';
import SearchPage from './pages/SearchPage';
import FavoritesPage from './pages/FavoritesPage';
import PaymentPage from './pages/PaymentPage';
import ProfilePage from './pages/ProfilePage';
import AdminPage from './pages/AdminPage';
import NotificationsPage from './pages/NotificationsPage';
import OfertaPage from './pages/OfertaPage';
import PrivacyPage from './pages/PrivacyPage';
import SupportPage from './pages/SupportPage';

// Components
import LoadingScreen from './components/LoadingScreen';
import SubscriptionWall from './components/SubscriptionWall';
import AdBanner from './components/AdBanner';

// Уровень вложенности
const getPageLevel = (pathname) => {
  if (pathname === '/') return 0;
  if (pathname.startsWith('/country/')) return 1;
  if (pathname.startsWith('/city/')) return 2;
  if (pathname.startsWith('/place/')) return 3;
  if (pathname === '/oferta' || pathname === '/privacy') return 2;
  if (pathname.startsWith('/payment') || pathname.startsWith('/support')) return 2;
  return 1;
};

// Направление: 1 = вперёд (справа), -1 = назад (слева)
const getDirection = (currentPath, prevPath) => {
  if (currentPath === '/') return -1;
  if (prevPath === '/') return 1;

  const currentLevel = getPageLevel(currentPath);
  const prevLevel = getPageLevel(prevPath);

  if (currentLevel !== prevLevel) {
    return currentLevel > prevLevel ? 1 : -1;
  }
  return 1;
};

// Scroll positions storage (outside component to persist across renders)
const __scrollPositions = {};

function App() {
  const { isReady, webApp } = useTelegram();
  const location = useLocation();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const directionRef = useRef(1);
  const prevPathRef = useRef('/');
  const isBackNav = useRef(false);

  const isAdminPage = location.pathname.startsWith('/admin');
  const isHomePage = location.pathname === '/';

  // Направление синхронно
  if (location.pathname !== prevPathRef.current) {
    // Save scroll position of the page we're leaving
    try {
      const wrapper = document.querySelector('.page-wrapper');
      if (wrapper) {
        __scrollPositions[prevPathRef.current] = wrapper.scrollTop;
      }
    } catch (e) { /* ignore */ }

    directionRef.current = getDirection(location.pathname, prevPathRef.current);
    prevPathRef.current = location.pathname;
  }

  // BackButton - show on all pages except home
  useEffect(() => {
    if (!webApp?.BackButton) return;
    if (isHomePage) {
      webApp.BackButton.hide();
    } else {
      webApp.BackButton.show();
    }
  }, [isHomePage, webApp]);

  // Обработчик назад
  useEffect(() => {
    if (!webApp?.BackButton) return;
    const handleBack = () => {
      // Проверяем глобальный флаг fullscreen галереи
      if (window.__fullscreenGalleryOpen && window.__closeFullscreenGallery) {
        console.log("Closing fullscreen gallery");
        window.__closeFullscreenGallery();
        return;
      }

      // На главной - закрыть мини-апп
      if (isHomePage) {
        webApp.close();
        return;
      }
      isBackNav.current = true;
      if (location.pathname.startsWith('/place/')) {
        const params = new URLSearchParams(location.search);
        const from = params.get('from');
        if (from === 'favorites') navigate('/favorites');
        else if (from === 'notifications') navigate('/notifications');
        else if (from === 'search') navigate('/search');
        else navigate(-1);
      } else if (location.pathname.startsWith('/city/')) {
        navigate(-1);
      } else if (location.pathname.startsWith('/country/')) {
        navigate('/');
      } else if (location.pathname === '/search') {
        const params = new URLSearchParams(location.search);
        const cityId = params.get('city_id');
        const countryId = params.get('country_id');
        if (cityId) navigate('/city/' + cityId);
        else if (countryId) navigate('/country/' + countryId);
        else navigate('/');
      } else if (location.pathname.startsWith('/payment')) {
        webApp.close();
      } else if (location.pathname.startsWith('/admin')) {
        // Check if modal is open
        if (window.__adminModalOpen && window.__closeAdminModal) {
          window.__closeAdminModal();
          return;
        }
        webApp.close();
      } else if (location.pathname.startsWith('/support')) {
        navigate(-1);
      } else {
        navigate('/');
      }
    };
    webApp.BackButton.onClick(handleBack);
    return () => webApp.BackButton.offClick(handleBack);
  }, [location.pathname, location.search, navigate, webApp, isHomePage]);

  // Загрузка пользователя с retry
  useEffect(() => {
    if (!isReady) return;
    let cancelled = false;
    const fetchUser = async (attempt = 1) => {
      try {
        const response = await getMe();
        if (!cancelled) setUser(response.data.user);
      } catch (err) {
        // Retry up to 3 times on auth errors (token may be refreshing)
        if (attempt < 3 && err.response && (err.response.status === 401 || err.response.status === 403)) {
          await new Promise(r => setTimeout(r, 1000 * attempt));
          if (!cancelled) return fetchUser(attempt + 1);
        }
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchUser();
    return () => { cancelled = true; };
  }, [isReady]);

  // Refresh user on visibility change — keep previous state on error
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && user) {
        getMe()
          .then((res) => {
            if (res.data?.user) setUser(res.data.user);
          })
          .catch(() => {
            // Keep current user state — don't reset to null on transient errors
          });
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [user]);

  // Set scroll BEFORE browser paints — no visible jump
  useLayoutEffect(() => {
    if (!isBackNav.current) return;
    const saved = __scrollPositions[location.pathname];
    if (saved && saved > 0) {
      const wrappers = document.querySelectorAll('.page-wrapper');
      const w = wrappers[wrappers.length - 1];
      if (w) w.scrollTop = saved;
    }
  }, [location.pathname]);

  // Fallback: keep trying if content wasn't tall enough yet
  useEffect(() => {
    if (!isBackNav.current) return;
    isBackNav.current = false;
    const saved = __scrollPositions[location.pathname];
    if (saved && saved > 0) {
      let done = false;
      const restore = () => {
        if (done) return;
        const wrappers = document.querySelectorAll('.page-wrapper');
        const w = wrappers[wrappers.length - 1];
        if (w) {
          w.scrollTop = saved;
          if (w.scrollTop >= saved - 5) done = true;
        }
      };
      restore();
      const interval = setInterval(restore, 50);
      const maxTimer = setTimeout(() => { clearInterval(interval); restore(); }, 3000);
      return () => { clearInterval(interval); clearTimeout(maxTimer); };
    }
  }, [location.pathname]);

  if (loading) return <LoadingScreen />;

  const hasAccess = user?.hasActiveSubscription || user?.isAdmin || user?.isModerator;
  const direction = directionRef.current;

  const variants = {
    enter: (dir) => ({ x: dir > 0 ? '100%' : '-100%' }),
    center: { x: 0 },
    exit: (dir) => ({ x: dir > 0 ? '-100%' : '100%' })
  };

  return (
    <div className="app-container">
      <style>{`
        .app-container {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          overflow: hidden;
          background: #FAFAF9;
        }
        .page-wrapper {
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          overflow-y: auto;
          overflow-x: hidden;
          overscroll-behavior-y: contain;
          touch-action: pan-y;
          background: #FAFAF9;
        }
        .page-content {
          min-height: 100%;
        }
      `}</style>

      <AnimatePresence initial={false} custom={direction}>
        <motion.div
          key={location.pathname}
          className="page-wrapper"
          custom={direction}
          variants={variants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ type: 'tween', duration: 0.4, ease: [0.4, 0, 0.2, 1] }}
        >
          <div className="page-content" style={{ paddingBottom: isAdminPage ? 0 : '60px' }}>
            <Routes location={location}>
              <Route path="/" element={hasAccess ? <HomePage user={user} /> : <SubscriptionWall user={user} />} />
              <Route path="/country/:id" element={hasAccess ? <CountryPage user={user} /> : <SubscriptionWall user={user} />} />
              <Route path="/city/:id" element={hasAccess ? <CityPage user={user} /> : <SubscriptionWall user={user} />} />
              <Route path="/place/:id" element={hasAccess ? <PlacePage user={user} /> : <SubscriptionWall user={user} />} />
              <Route path="/search" element={hasAccess ? <SearchPage user={user} /> : <SubscriptionWall user={user} />} />
              <Route path="/favorites" element={hasAccess ? <FavoritesPage user={user} /> : <SubscriptionWall user={user} />} />
              <Route path="/payment/*" element={<PaymentPage user={user} setUser={setUser} />} />
              <Route path="/profile" element={<ProfilePage user={user} />} />
              <Route path="/notifications" element={hasAccess ? <NotificationsPage user={user} /> : <SubscriptionWall user={user} />} />
              <Route path="/oferta" element={<OfertaPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/support" element={<SupportPage user={user} />} />
              <Route path="/support/:ticketId" element={<SupportPage user={user} />} />
              <Route path="/admin/*" element={user?.isAdmin || user?.isModerator ? <AdminPage user={user} /> : <div className="min-h-screen flex items-center justify-center"><p className="text-gray-600">Нет доступа</p></div>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
        </motion.div>
      </AnimatePresence>

      {!isAdminPage && <AdBanner />}
    </div>
  );
}

export default App;
