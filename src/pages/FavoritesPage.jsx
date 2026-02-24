import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart, MapPin, ChevronRight } from 'lucide-react';
import { getFavorites } from '../api';
import { useTelegram } from '../hooks/useTelegram';

const FavoritesPage = ({ user }) => {
  const navigate = useNavigate();
  const { setBackButton, hideBackButton, hapticFeedback } = useTelegram();
  const [favorites, setFavorites] = useState([]);
  const [loading, setLoading] = useState(true);

  const handleBack = useCallback(() => {
    navigate('/');
  }, [navigate]);

  useEffect(() => {
    setBackButton(handleBack, true);
    fetchFavorites();

    return () => hideBackButton();
  }, [handleBack, setBackButton, hideBackButton]);

  const fetchFavorites = async () => {
    try {
      const response = await getFavorites();
      setFavorites(response.data);
    } catch (error) {
      console.error('Failed to fetch favorites:', error);
    } finally {
      setLoading(false);
    }
  };

  const handlePlaceClick = (place) => {
    hapticFeedback('light');
    navigate(`/place/${place.id}`);
  };

  return (
    <div className="min-h-screen">
      {/* Header */}
      <div className="bg-white border-b border-gray-100 p-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-red-50 rounded-full flex items-center justify-center">
            <Heart className="w-5 h-5 text-red-500" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-dark">Избранное</h1>
            <p className="text-sm text-gray-500">{favorites.length} мест</p>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-4">
        {loading ? (
          <div className="space-y-3">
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
        ) : favorites.length > 0 ? (
          <div className="space-y-3">
            {favorites.map((place) => (
              <button
                key={place.id}
                onClick={() => handlePlaceClick(place)}
                className="card w-full p-4 text-left flex items-center gap-4"
              >
                <div className="w-16 h-16 rounded-xl img-placeholder flex-shrink-0">
                  <span className="text-2xl">{place.category_icon}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-dark">{place.name}</h3>
                  <div className="flex items-center gap-1 text-sm text-gray-500 mt-1">
                    <MapPin className="w-3 h-3" />
                    <span>{place.country_flag} {place.city_name}</span>
                  </div>
                  <span
                    className="text-xs mt-1 inline-block"
                    style={{ color: place.category_color }}
                  >
                    {place.category_name}
                  </span>
                </div>
                <ChevronRight className="w-5 h-5 text-gray-400 flex-shrink-0" />
              </button>
            ))}
          </div>
        ) : (
          <div className="text-center py-16">
            <Heart className="w-16 h-16 text-gray-200 mx-auto mb-4" />
            <p className="text-gray-500 font-medium">Пока пусто</p>
            <p className="text-sm text-gray-400 mt-1">
              Добавляйте места в избранное,<br />чтобы не потерять их
            </p>
            <button
              onClick={() => navigate('/')}
              className="btn btn-primary mt-6"
            >
              Найти места
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default FavoritesPage;
