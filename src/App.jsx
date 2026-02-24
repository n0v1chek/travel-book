import { useEffect, useState } from 'react';
import { Routes, Route, useNavigate } from 'react-router-dom';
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

// Components
import LoadingScreen from './components/LoadingScreen';
import SubscriptionWall from './components/SubscriptionWall';

function App() {
  const { isReady } = useTelegram();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isReady) return;

    const fetchUser = async () => {
      try {
        const response = await getMe();
        setUser(response.data.user);
      } catch (err) {
        console.error('Failed to get user:', err);
        // При ошибке авторизации - показываем SubscriptionWall с null user
        // Это позволит новым пользователям увидеть предложение подписки
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    fetchUser();
  }, [isReady]);

  if (loading) {
    return <LoadingScreen />;
  }

  // Check if subscription is required
  const requiresSubscription = (path) => {
    const freeRoutes = ['/payment', '/profile', '/admin'];
    return !freeRoutes.some(route => path.startsWith(route));
  };

  return (
    <div className="min-h-screen bg-light">
      <Routes>
        <Route
          path="/"
          element={
            user?.hasActiveSubscription || user?.isAdmin ? (
              <HomePage user={user} />
            ) : (
              <SubscriptionWall user={user} />
            )
          }
        />
        <Route
          path="/country/:id"
          element={
            user?.hasActiveSubscription || user?.isAdmin ? (
              <CountryPage user={user} />
            ) : (
              <SubscriptionWall user={user} />
            )
          }
        />
        <Route
          path="/city/:id"
          element={
            user?.hasActiveSubscription || user?.isAdmin ? (
              <CityPage user={user} />
            ) : (
              <SubscriptionWall user={user} />
            )
          }
        />
        <Route
          path="/place/:id"
          element={
            user?.hasActiveSubscription || user?.isAdmin ? (
              <PlacePage user={user} />
            ) : (
              <SubscriptionWall user={user} />
            )
          }
        />
        <Route
          path="/search"
          element={
            user?.hasActiveSubscription || user?.isAdmin ? (
              <SearchPage user={user} />
            ) : (
              <SubscriptionWall user={user} />
            )
          }
        />
        <Route
          path="/favorites"
          element={
            user?.hasActiveSubscription || user?.isAdmin ? (
              <FavoritesPage user={user} />
            ) : (
              <SubscriptionWall user={user} />
            )
          }
        />
        <Route path="/payment/*" element={<PaymentPage user={user} setUser={setUser} />} />
        <Route path="/profile" element={<ProfilePage user={user} />} />
        <Route
          path="/admin/*"
          element={
            user?.isAdmin ? (
              <AdminPage user={user} />
            ) : (
              <div className="min-h-screen flex items-center justify-center">
                <p className="text-gray-600">Нет доступа</p>
              </div>
            )
          }
        />
      </Routes>
    </div>
  );
}

export default App;
