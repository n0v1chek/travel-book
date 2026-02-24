import { useEffect, useState, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Heart, MapPin, Phone, Globe, Clock, DollarSign,
  Lightbulb, ExternalLink, ChevronLeft, ChevronRight, Play
} from 'lucide-react';
import { getPlace, toggleFavorite } from '../api';
import { useTelegram } from '../hooks/useTelegram';

const PlacePage = ({ user }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { setBackButton, hideBackButton, hapticFeedback, openLink } = useTelegram();
  const [place, setPlace] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isFavorite, setIsFavorite] = useState(false);
  const [currentMediaIndex, setCurrentMediaIndex] = useState(0);

  const handleBack = useCallback(() => {
    navigate(-1);
  }, [navigate]);

  useEffect(() => {
    setBackButton(handleBack, true);
    fetchPlace();

    return () => hideBackButton();
  }, [id, handleBack, setBackButton, hideBackButton]);

  const fetchPlace = async () => {
    try {
      const response = await getPlace(id);
      setPlace(response.data);
      setIsFavorite(response.data.isFavorite);
    } catch (error) {
      console.error('Failed to fetch place:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleFavorite = async () => {
    hapticFeedback('medium');
    try {
      const response = await toggleFavorite(id);
      setIsFavorite(response.data.isFavorite);
    } catch (error) {
      console.error('Failed to toggle favorite:', error);
    }
  };

  const handleLinkClick = (url) => {
    hapticFeedback('light');
    openLink(url, { try_instant_view: true });
  };

  const nextMedia = () => {
    if (place?.media?.length > 1) {
      setCurrentMediaIndex((prev) => (prev + 1) % place.media.length);
    }
  };

  const prevMedia = () => {
    if (place?.media?.length > 1) {
      setCurrentMediaIndex((prev) => (prev - 1 + place.media.length) % place.media.length);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen">
        <div className="h-64 skeleton" />
        <div className="p-4 space-y-4">
          <div className="h-8 skeleton w-3/4" />
          <div className="h-4 skeleton w-full" />
          <div className="h-4 skeleton w-2/3" />
        </div>
      </div>
    );
  }

  if (!place) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-gray-500">Место не найдено</p>
      </div>
    );
  }

  const currentMedia = place.media?.[currentMediaIndex];

  return (
    <div className="min-h-screen pb-6">
      {/* Media Gallery */}
      <div className="relative">
        {place.media?.length > 0 ? (
          <div className="relative h-64">
            {currentMedia.type === 'video' ? (
              <video
                src={currentMedia.url}
                className="w-full h-full object-cover"
                controls
                playsInline
              />
            ) : (
              <img
                src={currentMedia.url}
                alt={place.name}
                className="w-full h-full object-cover"
              />
            )}

            {/* Media navigation */}
            {place.media.length > 1 && (
              <>
                <button
                  onClick={prevMedia}
                  className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 bg-black/50 rounded-full flex items-center justify-center"
                >
                  <ChevronLeft className="w-5 h-5 text-white" />
                </button>
                <button
                  onClick={nextMedia}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 bg-black/50 rounded-full flex items-center justify-center"
                >
                  <ChevronRight className="w-5 h-5 text-white" />
                </button>

                {/* Dots indicator */}
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5">
                  {place.media.map((_, index) => (
                    <button
                      key={index}
                      onClick={() => setCurrentMediaIndex(index)}
                      className={`w-2 h-2 rounded-full transition-all ${
                        index === currentMediaIndex ? 'bg-white w-4' : 'bg-white/50'
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="h-48 img-placeholder">
            <span className="text-5xl">{place.category_icon}</span>
          </div>
        )}

        {/* Favorite button */}
        <button
          onClick={handleToggleFavorite}
          className="absolute top-4 right-4 w-10 h-10 bg-white rounded-full shadow-md flex items-center justify-center"
        >
          <Heart
            className={`w-5 h-5 ${isFavorite ? 'fill-red-500 text-red-500' : 'text-gray-400'}`}
          />
        </button>
      </div>

      {/* Content */}
      <div className="p-4">
        {/* Breadcrumb */}
        <div className="flex items-center gap-1 text-sm text-gray-500 mb-2">
          <span>{place.country_flag}</span>
          <span>{place.country_name}</span>
          <span>•</span>
          <span>{place.city_name}</span>
        </div>

        {/* Title & Category */}
        <div className="flex items-start justify-between gap-4 mb-4">
          <h1 className="text-2xl font-bold text-dark">{place.name}</h1>
          <span
            className="chip text-sm flex-shrink-0"
            style={{ backgroundColor: `${place.category_color}20`, color: place.category_color }}
          >
            {place.category_icon} {place.category_name}
          </span>
        </div>

        {/* Description */}
        {place.description && (
          <p className="text-gray-600 mb-6 whitespace-pre-line">{place.description}</p>
        )}

        {/* Info cards */}
        <div className="space-y-3 mb-6">
          {place.address && (
            <div className="card p-4 flex items-start gap-3">
              <MapPin className="w-5 h-5 text-primary-500 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm text-gray-500">Адрес</p>
                <p className="text-dark">{place.address}</p>
                {place.coordinates && (
                  <button
                    onClick={() => handleLinkClick(`https://maps.google.com/?q=${place.coordinates}`)}
                    className="text-primary-500 text-sm mt-1 flex items-center gap-1"
                  >
                    Открыть на карте <ExternalLink className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          )}

          {place.phone && (
            <div className="card p-4 flex items-start gap-3">
              <Phone className="w-5 h-5 text-primary-500 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm text-gray-500">Телефон</p>
                <a href={`tel:${place.phone}`} className="text-dark">{place.phone}</a>
              </div>
            </div>
          )}

          {place.website && (
            <div className="card p-4 flex items-start gap-3">
              <Globe className="w-5 h-5 text-primary-500 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm text-gray-500">Сайт</p>
                <button
                  onClick={() => handleLinkClick(place.website)}
                  className="text-primary-500 flex items-center gap-1"
                >
                  {place.website.replace(/^https?:\/\//, '').split('/')[0]}
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}

          {place.working_hours && (
            <div className="card p-4 flex items-start gap-3">
              <Clock className="w-5 h-5 text-primary-500 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm text-gray-500">Часы работы</p>
                <p className="text-dark whitespace-pre-line">{place.working_hours}</p>
              </div>
            </div>
          )}

          {place.price_range && (
            <div className="card p-4 flex items-start gap-3">
              <DollarSign className="w-5 h-5 text-primary-500 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm text-gray-500">Ценовая категория</p>
                <p className="text-dark">{place.price_range}</p>
              </div>
            </div>
          )}
        </div>

        {/* Tips */}
        {place.tips && (
          <div className="bg-secondary-50 rounded-2xl p-4 mb-6">
            <div className="flex items-center gap-2 mb-2">
              <Lightbulb className="w-5 h-5 text-secondary-500" />
              <h3 className="font-semibold text-dark">Советы</h3>
            </div>
            <p className="text-gray-600 whitespace-pre-line">{place.tips}</p>
          </div>
        )}

        {/* Links */}
        {place.links?.length > 0 && (
          <div>
            <h3 className="font-semibold text-dark mb-3">Полезные ссылки</h3>
            <div className="space-y-2">
              {place.links.map((link) => (
                <button
                  key={link.id}
                  onClick={() => handleLinkClick(link.url)}
                  className="card w-full p-4 flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    {link.icon && <span className="text-xl">{link.icon}</span>}
                    <span className="text-dark">{link.title}</span>
                  </div>
                  <ExternalLink className="w-4 h-4 text-gray-400" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PlacePage;
