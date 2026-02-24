import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Heart, User, ChevronRight, Globe, Bell } from 'lucide-react';
import { getCountries, getFavorites, getUnreadCount, getSupportUnreadCount } from '../api';
import { useTelegram } from '../hooks/useTelegram';

const HomePage = ({ user }) => {
  const navigate = useNavigate();
  const { hapticFeedback } = useTelegram();
  const [countries, setCountries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [favoritesCount, setFavoritesCount] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadSupport, setUnreadSupport] = useState(0);

  useEffect(() => {
    // Polling для счётчиков каждые 30 сек
    const pollInterval = setInterval(() => {
      fetchUnreadNotifications();
      fetchUnreadSupport();
    }, 30000);
    
    return () => clearInterval(pollInterval);
  }, []);

  useEffect(() => {
    fetchCountries();
    fetchFavoritesCount();
    fetchUnreadNotifications();
    fetchUnreadSupport();
  }, []);

  const fetchCountries = async () => {
    try {
      const response = await getCountries();
      setCountries(response.data);
    } catch (error) {
      console.error('Failed to fetch countries:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchFavoritesCount = async () => {
    try {
      const response = await getFavorites();
      setFavoritesCount(response.data?.length || 0);
    } catch (error) {
      console.error('Failed to fetch favorites:', error);
    }
  };

  const fetchUnreadNotifications = async () => {
    try {
      const response = await getUnreadCount();
      setUnreadNotifications(response.data?.count || 0);
    } catch (error) {
      console.error('Failed to fetch notifications:', error);
    }
  };

  const fetchUnreadSupport = async () => {
    try {
      const response = await getSupportUnreadCount();
      setUnreadSupport(response.data?.count || 0);
    } catch (error) {
      console.error('Failed to fetch support unread:', error);
    }
  };

  const handleCountryClick = (country) => {
    hapticFeedback('light');
    navigate(`/country/${country.id}`);
  };

  return (
    <div className="min-h-screen pb-20">
      {/* Header */}
      <div className="bg-gradient-to-br from-primary-500 to-primary-600 p-4 pt-12 pb-8 rounded-b-3xl" style={{ paddingTop: "95px" }}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-white">Travel Book</h1>
            <p className="text-primary-100 text-sm">Привет, {user?.firstName || 'путешественник'}!</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                hapticFeedback('light');
                navigate('/notifications');
              }}
              className={`w-10 h-10 rounded-full flex items-center justify-center ${unreadNotifications > 0 ? 'bg-[#FF6B6B]' : 'bg-white/20'}`}
            >
              <div className="relative">
                <Bell className={`w-6 h-6 ${unreadNotifications > 0 ? 'text-white/20' : 'text-white'}`} />
                {unreadNotifications > 0 && (
                  <span className="absolute inset-0 flex items-center justify-center text-white text-[10px] font-bold">
                    {unreadNotifications > 99 ? '99' : unreadNotifications}
                  </span>
                )}
              </div>
            </button>
            <button
              onClick={() => navigate('/profile')}
              className={`w-10 h-10 rounded-full flex items-center justify-center relative ${unreadSupport > 0 ? 'bg-[#FF6B6B]' : 'bg-white/20'}`}
            >
              <User className={`w-6 h-6 ${unreadSupport > 0 ? 'text-white/20' : 'text-white'}`} />
              {unreadSupport > 0 && (
                <span className="absolute inset-0 flex items-center justify-center text-white text-[10px] font-bold">
                  {unreadSupport > 99 ? '99' : unreadSupport}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Search */}
        <button
          onClick={() => navigate('/search')}
          className="w-full bg-white/20 backdrop-blur-sm rounded-xl px-4 py-3 flex items-center gap-3 text-white/80"
        >
          <Search className="w-5 h-5" />
          <span>Поиск мест...</span>
        </button>
      </div>

      {/* Countries */}
      <div className="p-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-dark">Выберите страну</h2>
          <button
            onClick={() => navigate('/favorites')}
            className="flex items-center gap-1.5 text-sm font-medium"
          >
            <div className="relative">
              <Heart className={`w-8 h-8 ${favoritesCount > 0 ? 'text-[#FF6B6B] fill-[#FF6B6B]' : 'text-primary-500'}`} />
              {favoritesCount > 0 && (
                <span className="absolute inset-0 flex items-center justify-center text-white text-[11px] font-bold">
                  {favoritesCount > 99 ? '99' : favoritesCount}
                </span>
              )}
            </div>
          </button>
        </div>

        {loading ? (
          <div className="space-y-3 animate-stagger">
            {[1, 2, 3].map((i) => (
              <div key={i} className="card p-4">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 skeleton rounded-xl" />
                  <div className="flex-1">
                    <div className="h-5 skeleton w-32 mb-2" />
                    <div className="h-4 skeleton w-24" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : countries.length > 0 ? (
          <div className="space-y-3 animate-stagger">
            {countries.map((country) => (
              <CountryCard key={country.id} country={country} onClick={() => handleCountryClick(country)} />
            ))}
          </div>
        ) : (
          <div className="text-center py-12">
            <Globe className="w-16 h-16 text-gray-200 mx-auto mb-4" />
            <p className="text-gray-500 font-medium">Страны пока не добавлены</p>
            <p className="text-sm text-gray-400 mt-1">Скоро здесь появятся направления</p>
          </div>
        )}
      </div>
    </div>
  );
};

// Separate component for country card with its own image error state
const CountryCard = ({ country, onClick }) => {
  const [imgError, setImgError] = useState(false);

  const showImage = country.cover_image && !imgError;

  return (
    <button
      onClick={onClick}
      className="card w-full p-4 text-left flex items-center gap-4"
    >
      {showImage ? (
        <img
          src={country.cover_image}
          alt={country.name}
          loading="lazy"
          className="w-28 h-20 rounded-xl object-cover bg-gray-100 flex-shrink-0"
          onError={() => setImgError(true)}
        />
      ) : country.flag ? (
        <div className="w-28 h-20 rounded-xl img-placeholder text-3xl flex items-center justify-center bg-gradient-to-br from-gray-100 to-gray-200 flex-shrink-0">
          {country.flag}
        </div>
      ) : (
        <div className="w-28 h-20 flex-shrink-0" />
      )}
      <div className="flex-1">
        <h3 className="font-semibold text-dark">{country.name}</h3>
        {country.name_en && country.name_en !== country.name && (
          <p className="text-xs text-gray-400">{country.name_en}</p>
        )}
        {country.description && (
          <p className="text-sm text-gray-500 line-clamp-1">{country.description}</p>
        )}
      </div>
      <ChevronRight className="w-5 h-5 text-gray-400" />
    </button>
  );
};

export default HomePage;
