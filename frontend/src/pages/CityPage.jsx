import { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ChevronRight, Search, MapPin, X } from 'lucide-react';
import { getCity, getPlacesByCity } from '../api';
import { useTelegram } from '../hooks/useTelegram';
const CityPage = ({ user }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { hapticFeedback } = useTelegram();
  const [city, setCity] = useState(null);
  const [places, setPlaces] = useState([]);
  const initialCategory = searchParams.get('category');
  const initialDistrict = searchParams.get('district');
  const [selectedCategory, setSelectedCategory] = useState(initialCategory ? parseInt(initialCategory) : null);
  const [selectedDistrict, setSelectedDistrict] = useState(initialDistrict ? parseInt(initialDistrict) : null);
  const [loading, setLoading] = useState(true);
  const [placesLoading, setPlacesLoading] = useState(false);
  const [headerImageError, setHeaderImageError] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const handleBack = useCallback(() => {
    if (city?.country_id) {
      navigate(`/country/${city.country_id}`);
    } else {
      navigate("/");
    }
  }, [navigate, city]);
  useEffect(() => {
    window.scrollTo(0, 0);
    fetchCity(selectedDistrict);
  }, [id]);
  useEffect(() => {
    if (city) {
      fetchPlaces();
    }
  }, [city, selectedCategory, selectedDistrict]);

  // Refetch city categories when district changes
  useEffect(() => {
    if (city && selectedDistrict !== null) {
      fetchCity(selectedDistrict);
    } else if (city && selectedDistrict === null) {
      fetchCity();
    }
  }, [selectedDistrict]);
  const fetchCity = async (districtId = null) => {
    try {
      const response = await getCity(id, districtId);
      setCity(response.data);
      setHeaderImageError(false);
    } catch (error) {
      console.error('Failed to fetch city:', error);
    } finally {
      setLoading(false);
    }
  };
  const fetchPlaces = async () => {
    setPlacesLoading(true);
    try {
      const response = await getPlacesByCity(id, selectedCategory, selectedDistrict);
      setPlaces(response.data);
    } catch (error) {
      console.error('Failed to fetch places:', error);
    } finally {
      setPlacesLoading(false);
    }
  };
  const handleDistrictClick = (district) => {
    hapticFeedback('light');
    setSelectedDistrict(district === selectedDistrict ? null : district);
    setSelectedCategory(null);
  };
  const handleCategoryClick = (categoryId) => {
    hapticFeedback('light');
    setSelectedCategory(categoryId === selectedCategory ? null : categoryId);
  };
  const handlePlaceClick = (place) => {
    hapticFeedback('light');
    // Save current filters in URL so navigate(-1) returns to filtered CityPage
    const params = new URLSearchParams();
    if (selectedCategory) params.set('category', selectedCategory);
    if (selectedDistrict) params.set('district', selectedDistrict);
    const qs = params.toString();
    // Preserve basePath (e.g. /travelbot) from current URL
    const basePath = window.location.pathname.split('/city/')[0];
    window.history.replaceState(null, '', `${basePath}/city/${id}${qs ? '?' + qs : ''}`);
    navigate(`/place/${place.id}?from=${selectedCategory || ''}&district=${selectedDistrict || ''}&city=${id}`);
  };

  const filteredPlaces = useMemo(() => {
    if (!searchQuery.trim()) return places;
    const query = searchQuery.toLowerCase().trim();
    return places.filter(place =>
      place.name?.toLowerCase().includes(query) ||
      place.name_en?.toLowerCase().includes(query) ||
      place.description?.toLowerCase().includes(query) ||
      place.category_name?.toLowerCase().includes(query) ||
      place.district_name?.toLowerCase().includes(query)
    );
  }, [places, searchQuery]);

  if (loading) {
    return (
      <div className="min-h-screen">
        <div className="skeleton" style={{ height: "256px" }} />
        <div className="p-4">
          <div className="flex gap-2 overflow-x-auto pb-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-9 w-24 skeleton rounded-full flex-shrink-0" />
            ))}
          </div>
          <div className="space-y-3 animate-stagger">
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
  const showHeaderImage = city.cover_image && !headerImageError;
  return (
    <div className="min-h-screen pb-6">
      {/* Cover Image */}
      {showHeaderImage ? (
        <div className="relative" style={{ height: "256px" }}>
          <img
            src={city.cover_image}
            alt={city.name}
            className="w-full h-full object-cover select-none"
            draggable={false}
            onError={() => setHeaderImageError(true)}
          />
        </div>
      ) : (
        <div className="bg-gray-50" style={{ height: "120px" }} />
      )}
      {/* Content */}
      <div className="p-4">
        {/* Breadcrumb */}
        <div className="flex items-center gap-1 text-sm text-gray-500 mb-2">
          <span>{city.country_flag}</span>
          <span>{city.country_name}</span>
        </div>
        {/* Title */}
        <h1 className="text-2xl font-bold text-dark mb-1">{city.name}</h1>
        {city.name_en && city.name_en !== city.name && (
          <p className="text-sm text-gray-400 mb-2">{city.name_en}</p>
        )}
        {/* Description */}
        {city.description && (
          <p className="text-gray-600 mb-4">{city.description}</p>
        )}
        {/* Inline Search */}
        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={(e) => {
              setTimeout(() => {
                e.target.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }, 300);
            }}
            placeholder={`Поиск в ${city.name}...`}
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
        {/* Districts */}
        {city.districts?.length > 0 && (
          <div className="mb-2">
            <div className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4 scrollbar-hide">
              <button
                onClick={() => handleDistrictClick(null)}
                className={`chip flex-shrink-0 ${
                  !selectedDistrict
                    ? 'bg-gray-700 text-white'
                    : 'bg-gray-100 text-gray-700'
                }`}
              >
                Все районы
              </button>
              {city.districts.map((district) => (
                <button
                  key={district.id}
                  onClick={() => handleDistrictClick(district.id)}
                  className={`chip flex-shrink-0 ${
                    selectedDistrict === district.id
                      ? 'bg-gray-700 text-white'
                      : 'bg-gray-100 text-gray-700'
                  }`}
                >
                  <span>{district.name}</span>
                  <span className="text-xs opacity-70">({district.places_count})</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {/* Categories */}
        {city.categories?.length > 0 && (
          <div className="mb-2">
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
                      ? { backgroundColor: cat.color || '#6B7280' }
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
        {placesLoading ? (
          <div className="space-y-3 animate-stagger">
            {[1, 2, 3].map((i) => (
              <div key={i} className="card p-4 h-24 skeleton" />
            ))}
          </div>
        ) : filteredPlaces.length > 0 ? (
          <div className="space-y-3 animate-stagger">
            {filteredPlaces.map((place) => (
              <PlaceCard
                key={place.id}
                place={place}
                onClick={() => handlePlaceClick(place)}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-12">
            <MapPin className="w-16 h-16 text-gray-200 mx-auto mb-4" />
            <p className="text-gray-500 font-medium">
              {searchQuery ? "Ничего не найдено" : selectedCategory ? "Нет мест в этой категории" : "Места пока не добавлены"}
            </p>
            <p className="text-sm text-gray-400 mt-1">
              {searchQuery ? "Попробуйте изменить запрос" : selectedCategory ? "Выберите другую категорию" : "Скоро здесь появятся интересные места"}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
// Separate component for place card with its own image error state
const PlaceCard = ({ place, onClick }) => {
  const [imgError, setImgError] = useState(false);
  const imageUrl = place.media?.[0]?.thumbnail || place.media?.[0]?.url || place.cover_image;
  const showImage = imageUrl && !imgError;
  return (
    <button
      onClick={onClick}
      className="card w-full p-4 text-left flex items-center gap-4"
    >
      {showImage ? (
        <img
          src={imageUrl}
          alt={place.name}
          loading="lazy"
          className="w-24 h-16 rounded-xl object-cover flex-shrink-0 bg-gray-100"
          onError={() => setImgError(true)}
        />
      ) : (
        <div className="w-24 h-16 rounded-xl flex-shrink-0 flex items-center justify-center bg-gradient-to-br from-gray-100 to-gray-200">
          <span className="text-xl">{place.category_icon || '📍'}</span>
        </div>
      )}
      <div className="flex-1 min-w-0">
        <h3 className="font-semibold text-dark line-clamp-1">{place.name}</h3>
        <p className="text-sm text-gray-500 line-clamp-1 mt-1">
          {place.description || ' '}
        </p>
        {place.price_range && (
          <span className="text-xs text-gray-400 mt-1 block">{place.price_range}</span>
        )}
      </div>
      <ChevronRight className="w-5 h-5 text-gray-400 flex-shrink-0" />
    </button>
  );
};
export default CityPage;
