import { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronRight, MapPin, Search, X } from 'lucide-react';
import { getCountry } from '../api';
import { useTelegram } from '../hooks/useTelegram';

const CountryPage = ({ user }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { hapticFeedback } = useTelegram();
  const [country, setCountry] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [imageError, setImageError] = useState(false);

  const handleBack = useCallback(() => {
    navigate('/');
  }, [navigate]);

  useEffect(() => {
    window.scrollTo(0, 0);
    fetchCountry();

  }, [id, handleBack]);

  const fetchCountry = async () => {
    try {
      const response = await getCountry(id);
      setCountry(response.data);
      setImageError(false);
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

  const filteredCities = useMemo(() => {
    if (!country?.cities) return [];
    if (!searchQuery.trim()) return country.cities;

    const query = searchQuery.toLowerCase().trim();
    return country.cities.filter(city =>
      city.name.toLowerCase().includes(query) ||
      city.name_en?.toLowerCase().includes(query) ||
      city.description?.toLowerCase().includes(query)
    );
  }, [country?.cities, searchQuery]);

  if (loading) {
    return (
      <div className="min-h-screen">
        <div className="skeleton" style={{ height: "256px" }} />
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

  const showImage = country.cover_image && !imageError;

  return (
    <div className="min-h-screen pb-6">
      {/* Cover Image */}
      {showImage ? (
        <div className="relative" style={{ height: "256px" }}>
          <img
            src={country.cover_image}
            alt={country.name}
            className="w-full h-full object-cover select-none"
            draggable={false}
            onError={() => setImageError(true)}
          />
        </div>
      ) : (
        <div className="bg-gray-50" style={{ height: "120px" }} />
      )}

      {/* Content */}
      <div className="p-4">
        {/* Title */}
        <div className="flex items-center gap-2 mb-1">
          <span className="text-3xl">{country.flag}</span>
          <h1 className="text-2xl font-bold text-dark">{country.name}</h1>
        </div>
        {country.name_en && country.name_en !== country.name && (
          <p className="text-sm text-gray-400 mb-2 ml-12">{country.name_en}</p>
        )}

        {/* Description */}
        {country.description && (
          <p className="text-gray-600 mb-4">{country.description}</p>
        )}

        {/* Search */}
        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Поиск города..."
            className="w-full pl-10 pr-10 py-3 bg-white border border-gray-200 rounded-xl text-base"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck="false"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 bg-gray-200 rounded-full flex items-center justify-center"
            >
              <X className="w-4 h-4 text-gray-500" />
            </button>
          )}
        </div>

        {/* Cities */}
        <h2 className="text-lg font-semibold text-dark mb-4">
          Города ({filteredCities.length}{searchQuery && ` из ${country.cities?.length || 0}`})
        </h2>

        {filteredCities.length > 0 ? (
          <div className="space-y-3 animate-stagger">
            {filteredCities.map((city) => (
              <CityCard key={city.id} city={city} onClick={() => handleCityClick(city)} />
            ))}
          </div>
        ) : (
          <div className="text-center py-12">
            <MapPin className="w-16 h-16 text-gray-200 mx-auto mb-4" />
            <p className="text-gray-500 font-medium">
              {searchQuery ? "Города не найдены" : "Города пока не добавлены"}
            </p>
            <p className="text-sm text-gray-400 mt-1">
              {searchQuery ? "Попробуйте изменить запрос" : "Скоро здесь появятся города"}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

const CityCard = ({ city, onClick }) => {
  const [imgError, setImgError] = useState(false);
  const showImage = city.cover_image && !imgError;

  return (
    <button
      onClick={onClick}
      className="card w-full p-4 text-left flex items-center gap-4"
    >
      {showImage ? (
        <img
          src={city.cover_image}
          alt={city.name}
          className="w-24 h-16 rounded-xl object-cover flex-shrink-0 bg-gray-100 select-none" draggable={false}
          onError={() => setImgError(true)}
        />
      ) : (
        <div className="w-24 h-16 flex-shrink-0" />
      )}
      <div className="flex-1 min-w-0">
        <h3 className="font-semibold text-dark truncate">{city.name}</h3>
        {city.name_en && city.name_en !== city.name && (
          <p className="text-xs text-gray-400 truncate">{city.name_en}</p>
        )}
        {city.description && (
          <p className="text-sm text-gray-500 line-clamp-1">{city.description}</p>
        )}
      </div>
      <ChevronRight className="w-5 h-5 text-gray-400 flex-shrink-0" />
    </button>
  );
};

export default CountryPage;
