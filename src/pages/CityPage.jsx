import { useEffect, useState, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronRight, Search } from 'lucide-react';
import { getCity, getPlacesByCity } from '../api';
import { useTelegram } from '../hooks/useTelegram';

const CityPage = ({ user }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { setBackButton, hideBackButton, hapticFeedback } = useTelegram();
  const [city, setCity] = useState(null);
  const [places, setPlaces] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [placesLoading, setPlacesLoading] = useState(false);

  const handleBack = useCallback(() => {
    navigate(-1);
  }, [navigate]);

  useEffect(() => {
    setBackButton(handleBack, true);
    fetchCity();

    return () => hideBackButton();
  }, [id, handleBack, setBackButton, hideBackButton]);

  useEffect(() => {
    if (city) {
      fetchPlaces();
    }
  }, [city, selectedCategory]);

  const fetchCity = async () => {
    try {
      const response = await getCity(id);
      setCity(response.data);
    } catch (error) {
      console.error('Failed to fetch city:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchPlaces = async () => {
    setPlacesLoading(true);
    try {
      const response = await getPlacesByCity(id, selectedCategory);
      setPlaces(response.data);
    } catch (error) {
      console.error('Failed to fetch places:', error);
    } finally {
      setPlacesLoading(false);
    }
  };

  const handleCategoryClick = (categoryId) => {
    hapticFeedback('light');
    setSelectedCategory(categoryId === selectedCategory ? null : categoryId);
  };

  const handlePlaceClick = (place) => {
    hapticFeedback('light');
    navigate(`/place/${place.id}`);
  };

  if (loading) {
    return (
      <div className="min-h-screen">
        <div className="h-40 skeleton" />
        <div className="p-4">
          <div className="flex gap-2 overflow-x-auto pb-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-9 w-24 skeleton rounded-full flex-shrink-0" />
            ))}
          </div>
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="card p-4 h-24 skeleton" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!city) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-gray-500">Город не найден</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-6">
      {/* Header */}
      <div className="relative">
        {city.cover_image ? (
          <img
            src={city.cover_image}
            alt={city.name}
            className="w-full h-40 object-cover"
          />
        ) : (
          <div className="w-full h-40 img-placeholder" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
        <div className="absolute bottom-4 left-4 right-4">
          <p className="text-white/80 text-sm mb-1">
            {city.country_flag} {city.country_name}
          </p>
          <h1 className="text-2xl font-bold text-white">{city.name}</h1>
        </div>
      </div>

      {/* Search Button */}
      <div className="px-4 -mt-5 relative z-10">
        <button
          onClick={() => navigate(`/search?city_id=${id}`)}
          className="w-full bg-white rounded-xl px-4 py-3 flex items-center gap-3 shadow-md text-gray-400"
        >
          <Search className="w-5 h-5" />
          <span>Поиск в {city.name}...</span>
        </button>
      </div>

      {/* Categories */}
      {city.categories?.length > 0 && (
        <div className="px-4 pt-4">
          <div className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4 scrollbar-hide">
            <button
              onClick={() => handleCategoryClick(null)}
              className={`chip flex-shrink-0 ${
                !selectedCategory
                  ? 'bg-primary-500 text-white'
                  : 'bg-gray-100 text-gray-700'
              }`}
            >
              Все
            </button>
            {city.categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => handleCategoryClick(cat.id)}
                className={`chip flex-shrink-0 ${
                  selectedCategory === cat.id
                    ? 'text-white'
                    : 'bg-gray-100 text-gray-700'
                }`}
                style={
                  selectedCategory === cat.id
                    ? { backgroundColor: cat.color }
                    : {}
                }
              >
                <span>{cat.icon}</span>
                <span>{cat.name}</span>
                <span className="text-xs opacity-70">({cat.places_count})</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Places */}
      <div className="p-4">
        {placesLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="card p-4 h-24 skeleton" />
            ))}
          </div>
        ) : places.length > 0 ? (
          <div className="space-y-3">
            {places.map((place) => (
              <button
                key={place.id}
                onClick={() => handlePlaceClick(place)}
                className="card w-full p-4 text-left"
              >
                <div className="flex gap-4">
                  {place.media?.[0] ? (
                    <img
                      src={place.media[0].thumbnail || place.media[0].url}
                      alt={place.name}
                      className="w-20 h-20 rounded-xl object-cover flex-shrink-0"
                    />
                  ) : (
                    <div className="w-20 h-20 rounded-xl img-placeholder flex-shrink-0">
                      <span className="text-2xl">{place.category_icon}</span>
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold text-dark">{place.name}</h3>
                      <ChevronRight className="w-5 h-5 text-gray-400 flex-shrink-0" />
                    </div>
                    {place.description && (
                      <p className="text-sm text-gray-500 line-clamp-2 mt-1">
                        {place.description}
                      </p>
                    )}
                    <div className="flex items-center gap-2 mt-2">
                      <span
                        className="chip text-xs py-1"
                        style={{ backgroundColor: `${place.category_color}20`, color: place.category_color }}
                      >
                        {place.category_icon} {place.category_name}
                      </span>
                      {place.price_range && (
                        <span className="text-xs text-gray-400">{place.price_range}</span>
                      )}
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="text-center py-12">
            <p className="text-gray-500">
              {selectedCategory ? 'Нет мест в этой категории' : 'Места пока не добавлены'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default CityPage;
