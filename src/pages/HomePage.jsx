import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Heart, User, ChevronRight } from 'lucide-react';
import { getCountries } from '../api';
import { useTelegram } from '../hooks/useTelegram';

const HomePage = ({ user }) => {
  const navigate = useNavigate();
  const { hideBackButton, hapticFeedback } = useTelegram();
  const [countries, setCountries] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    hideBackButton();
    fetchCountries();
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

  const handleCountryClick = (country) => {
    hapticFeedback('light');
    navigate(`/country/${country.id}`);
  };

  return (
    <div className="min-h-screen pb-20">
      {/* Header */}
      <div className="bg-gradient-to-br from-primary-500 to-primary-600 p-4 pt-6 pb-8 rounded-b-3xl">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-white">Travel Book</h1>
            <p className="text-primary-100 text-sm">Привет, {user?.firstName || 'путешественник'}!</p>
          </div>
          <button
            onClick={() => navigate('/profile')}
            className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center"
          >
            <User className="w-5 h-5 text-white" />
          </button>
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
            className="flex items-center gap-1 text-primary-500 text-sm font-medium"
          >
            <Heart className="w-4 h-4" />
            Избранное
          </button>
        </div>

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
        ) : (
          <div className="space-y-3">
            {countries.map((country) => (
              <button
                key={country.id}
                onClick={() => handleCountryClick(country)}
                className="card w-full p-4 text-left flex items-center gap-4"
              >
                {country.cover_image ? (
                  <img
                    src={country.cover_image}
                    alt={country.name}
                    className="w-16 h-16 rounded-xl object-cover"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-xl img-placeholder text-3xl">
                    {country.flag || '🌍'}
                  </div>
                )}
                <div className="flex-1">
                  <h3 className="font-semibold text-dark">{country.name}</h3>
                  {country.description && (
                    <p className="text-sm text-gray-500 line-clamp-1">{country.description}</p>
                  )}
                </div>
                <ChevronRight className="w-5 h-5 text-gray-400" />
              </button>
            ))}
          </div>
        )}

        {!loading && countries.length === 0 && (
          <div className="text-center py-12">
            <p className="text-gray-500">Страны пока не добавлены</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default HomePage;
