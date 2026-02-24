import { useEffect, useState, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronRight, MapPin } from 'lucide-react';
import { getCountry } from '../api';
import { useTelegram } from '../hooks/useTelegram';

const CountryPage = ({ user }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { setBackButton, hideBackButton, hapticFeedback } = useTelegram();
  const [country, setCountry] = useState(null);
  const [loading, setLoading] = useState(true);

  const handleBack = useCallback(() => {
    navigate('/');
  }, [navigate]);

  useEffect(() => {
    setBackButton(handleBack, true);
    fetchCountry();

    return () => hideBackButton();
  }, [id, handleBack, setBackButton, hideBackButton]);

  const fetchCountry = async () => {
    try {
      const response = await getCountry(id);
      setCountry(response.data);
    } catch (error) {
      console.error('Failed to fetch country:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCityClick = (city) => {
    hapticFeedback('light');
    navigate(`/city/${city.id}`);
  };

  if (loading) {
    return (
      <div className="min-h-screen">
        <div className="h-48 skeleton" />
        <div className="p-4 space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="card p-4">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 skeleton rounded-xl" />
                <div className="flex-1">
                  <div className="h-5 skeleton w-32 mb-2" />
                  <div className="h-4 skeleton w-24" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!country) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-gray-500">Страна не найдена</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-6">
      {/* Header */}
      <div className="relative">
        {country.cover_image ? (
          <img
            src={country.cover_image}
            alt={country.name}
            className="w-full h-48 object-cover"
          />
        ) : (
          <div className="w-full h-48 img-placeholder text-6xl">
            {country.flag || '🌍'}
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
        <div className="absolute bottom-4 left-4 right-4">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-3xl">{country.flag}</span>
            <h1 className="text-2xl font-bold text-white">{country.name}</h1>
          </div>
          {country.description && (
            <p className="text-white/80 text-sm">{country.description}</p>
          )}
        </div>
      </div>

      {/* Cities */}
      <div className="p-4">
        <h2 className="text-lg font-semibold text-dark mb-4">
          Города ({country.cities?.length || 0})
        </h2>

        {country.cities?.length > 0 ? (
          <div className="space-y-3">
            {country.cities.map((city) => (
              <button
                key={city.id}
                onClick={() => handleCityClick(city)}
                className="card w-full p-4 text-left flex items-center gap-4"
              >
                {city.cover_image ? (
                  <img
                    src={city.cover_image}
                    alt={city.name}
                    className="w-14 h-14 rounded-xl object-cover"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-xl img-placeholder">
                    <MapPin className="w-6 h-6 text-primary-500" />
                  </div>
                )}
                <div className="flex-1">
                  <h3 className="font-semibold text-dark">{city.name}</h3>
                  {city.description && (
                    <p className="text-sm text-gray-500 line-clamp-1">{city.description}</p>
                  )}
                </div>
                <ChevronRight className="w-5 h-5 text-gray-400" />
              </button>
            ))}
          </div>
        ) : (
          <div className="text-center py-12">
            <p className="text-gray-500">Города пока не добавлены</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default CountryPage;
