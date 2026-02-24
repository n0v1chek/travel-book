import { useEffect, useState, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, X, MapPin } from 'lucide-react';
import { searchPlaces } from '../api';
import { useTelegram } from '../hooks/useTelegram';

const SearchPage = ({ user }) => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { setBackButton, hideBackButton, hapticFeedback } = useTelegram();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const cityId = searchParams.get('city_id');
  const countryId = searchParams.get('country_id');

  const handleBack = useCallback(() => {
    navigate(-1);
  }, [navigate]);

  useEffect(() => {
    setBackButton(handleBack, true);
    return () => hideBackButton();
  }, [handleBack, setBackButton, hideBackButton]);

  useEffect(() => {
    const debounce = setTimeout(() => {
      if (query.length >= 2) {
        handleSearch();
      } else {
        setResults([]);
        setSearched(false);
      }
    }, 300);

    return () => clearTimeout(debounce);
  }, [query]);

  const handleSearch = async () => {
    setLoading(true);
    setSearched(true);
    try {
      const response = await searchPlaces(query, cityId, countryId);
      setResults(response.data);
    } catch (error) {
      console.error('Search error:', error);
    } finally {
      setLoading(false);
    }
  };

  const handlePlaceClick = (place) => {
    hapticFeedback('light');
    navigate(`/place/${place.id}`);
  };

  const clearSearch = () => {
    setQuery('');
    setResults([]);
    setSearched(false);
  };

  return (
    <div className="min-h-screen">
      {/* Search Header */}
      <div className="sticky top-0 bg-white border-b border-gray-100 p-4 z-10">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск мест..."
            className="search-input"
            autoFocus
          />
          {query && (
            <button
              onClick={clearSearch}
              className="absolute right-4 top-1/2 -translate-y-1/2"
            >
              <X className="w-5 h-5 text-gray-400" />
            </button>
          )}
        </div>
      </div>

      {/* Results */}
      <div className="p-4">
        {loading ? (
          <div className="space-y-3">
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
        ) : results.length > 0 ? (
          <div className="space-y-3">
            {results.map((place) => (
              <button
                key={place.id}
                onClick={() => handlePlaceClick(place)}
                className="card w-full p-4 text-left flex items-center gap-4"
              >
                <div className="w-14 h-14 rounded-xl img-placeholder flex-shrink-0">
                  <span className="text-xl">{place.category_icon}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-dark truncate">{place.name}</h3>
                  <div className="flex items-center gap-1 text-sm text-gray-500">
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
              </button>
            ))}
          </div>
        ) : searched ? (
          <div className="text-center py-12">
            <Search className="w-12 h-12 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500">Ничего не найдено</p>
            <p className="text-sm text-gray-400 mt-1">Попробуйте изменить запрос</p>
          </div>
        ) : (
          <div className="text-center py-12">
            <Search className="w-12 h-12 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500">Введите запрос для поиска</p>
            <p className="text-sm text-gray-400 mt-1">Минимум 2 символа</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default SearchPage;
