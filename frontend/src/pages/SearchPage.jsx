import { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, X, MapPin, Clock, Trash2 } from 'lucide-react';
import { searchPlaces } from '../api';
import { useTelegram } from '../hooks/useTelegram';

const SEARCH_HISTORY_KEY = 'travel_search_history';
const MAX_HISTORY_ITEMS = 10;

const SearchPage = ({ user }) => {
  const inputRef = useRef(null);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { hapticFeedback } = useTelegram();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [searchHistory, setSearchHistory] = useState([]);

  const cityId = searchParams.get('city_id');
  const countryId = searchParams.get('country_id');

  const handleBack = useCallback(() => {
    navigate(-1);
  }, [navigate]);

  useEffect(() => {
    loadSearchHistory();
  }, [handleBack]);

  // Отложенный фокус после анимации
  useEffect(() => {
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 400);
    return () => clearTimeout(timer);
  }, []);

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

  const loadSearchHistory = () => {
    try {
      const history = localStorage.getItem(SEARCH_HISTORY_KEY);
      if (history) {
        setSearchHistory(JSON.parse(history));
      }
    } catch (e) {
      console.error('Failed to load search history:', e);
    }
  };

  const saveToHistory = (searchQuery) => {
    try {
      const trimmed = searchQuery.trim();
      if (trimmed.length < 2) return;

      let history = [...searchHistory];
      // Remove duplicate if exists
      history = history.filter(h => h.toLowerCase() !== trimmed.toLowerCase());
      // Add to beginning
      history.unshift(trimmed);
      // Keep only last N items
      history = history.slice(0, MAX_HISTORY_ITEMS);

      setSearchHistory(history);
      localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(history));
    } catch (e) {
      console.error('Failed to save search history:', e);
    }
  };

  const clearHistory = () => {
    hapticFeedback('light');
    setSearchHistory([]);
    localStorage.removeItem(SEARCH_HISTORY_KEY);
  };

  const removeHistoryItem = (index) => {
    hapticFeedback('light');
    const history = searchHistory.filter((_, i) => i !== index);
    setSearchHistory(history);
    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(history));
  };

  const handleSearch = async () => {
    setLoading(true);
    setSearched(true);
    try {
      const response = await searchPlaces(query, cityId, countryId);
      setResults(response.data);
      // Save successful search to history
      if (response.data.length > 0) {
        saveToHistory(query);
      }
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

  const handleHistoryClick = (historyQuery) => {
    hapticFeedback('light');
    setQuery(historyQuery);
  };

  const clearSearch = () => {
    setQuery('');
    setResults([]);
    setSearched(false);
  };

  return (
    <div className="min-h-screen pt-[125px]">
      {/* Search Header */}
      <div className="sticky top-0 bg-white border-b border-gray-100 p-4 z-10">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск мест..."
            ref={inputRef}
            className="search-input"
            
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
          <div className="space-y-3 animate-stagger">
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
          <div className="space-y-3 animate-stagger">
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
            <Search className="w-16 h-16 text-gray-200 mx-auto mb-4" />
            <p className="text-gray-500 font-medium">Ничего не найдено</p>
            <p className="text-sm text-gray-400 mt-1">Попробуйте изменить запрос</p>
          </div>
        ) : (
          <>
            {/* Search History */}
            {searchHistory.length > 0 && !query && (
              <div className="mb-6">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-medium text-gray-500 flex items-center gap-2">
                    <Clock className="w-4 h-4" />
                    История поиска
                  </h3>
                  <button
                    onClick={clearHistory}
                    className="text-xs text-gray-400 flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    Очистить
                  </button>
                </div>
                <div className="space-y-2">
                  {searchHistory.map((item, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between bg-gray-50 rounded-xl px-4 py-3"
                    >
                      <button
                        onClick={() => handleHistoryClick(item)}
                        className="flex items-center gap-3 flex-1 text-left"
                      >
                        <Search className="w-4 h-4 text-gray-400" />
                        <span className="text-gray-700">{item}</span>
                      </button>
                      <button
                        onClick={() => removeHistoryItem(index)}
                        className="p-1 text-gray-400"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Empty State */}
            <div className="text-center py-12">
              <Search className="w-16 h-16 text-gray-200 mx-auto mb-4" />
              <p className="text-gray-500 font-medium">Введите запрос для поиска</p>
              <p className="text-sm text-gray-400 mt-1">Минимум 2 символа</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default SearchPage;
