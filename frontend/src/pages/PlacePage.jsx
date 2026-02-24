import { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Heart, MapPin, Phone, Globe, Clock, DollarSign,
  Lightbulb, ExternalLink, Play, Copy, Check, X
} from 'lucide-react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Pagination, Navigation, Keyboard, EffectFade } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/pagination';
import 'swiper/css/navigation';
import 'swiper/css/effect-fade';
import { getPlace, toggleFavorite } from '../api';
import { useTelegram } from '../hooks/useTelegram';

const PlacePage = ({ user }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fromCategory = searchParams.get('from');
  const fromDistrict = searchParams.get('district');
  const { hapticFeedback, openLink, showAlert, webApp } = useTelegram();
  const [place, setPlace] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isFavorite, setIsFavorite] = useState(false);
  const [currentMediaIndex, setCurrentMediaIndex] = useState(0);
  const [copiedField, setCopiedField] = useState(null);
  const touchStartRef = useRef(null);
  const touchEndRef = useRef(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const handleBack = useCallback(() => {
    // If fullscreen is open, just close it
    if (isFullscreen) {
      closeFullscreen();
      return;
    }

    // Check if came from notifications
    if (fromCategory === 'notifications') {
      navigate('/notifications');
      return;
    }

    // Check if came from favorites
    if (fromCategory === 'favorites') {
      navigate('/favorites');
      return;
    }

    if (place?.city_id) {
      // Use fromCategory if provided, otherwise use place's category
      const category = fromCategory !== null ? fromCategory : (place.category_id || '');
      navigate(`/city/${place.city_id}?category=${category}&district=${fromDistrict || ''}`);
    } else {
      navigate(-1);
    }
  }, [navigate, place, fromCategory, fromDistrict, isFullscreen]);

  useEffect(() => {
    window.scrollTo(0, 0);
    fetchPlace();

  }, [id]);

  // Устанавливаем глобальный флаг fullscreen для App.jsx
  useEffect(() => {
    window.__fullscreenGalleryOpen = isFullscreen;
    console.log("Fullscreen state:", isFullscreen);
    window.__closeFullscreenGallery = () => setIsFullscreen(false);
    return () => {
      window.__fullscreenGalleryOpen = false;
      window.__closeFullscreenGallery = null;
    };
  }, [isFullscreen]);

  // Lock/unlock body scroll when fullscreen
  useEffect(() => {
    if (isFullscreen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isFullscreen]);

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

  // Preload all gallery images on place load
  useEffect(() => {
    if (place?.media?.length > 1) {
      place.media.forEach((m) => {
        if (m.type === 'image') {
          const img = new Image();
          img.src = m.url.startsWith('/') ? window.location.origin + m.url : m.url;
        }
      });
    }
  }, [place]);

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
    
    openLink(url, { try_instant_view: true });
  };
  const handleMapClick = (coordinates, placeName) => {
    
    const [lat, lng] = coordinates.split(',').map(c => c.trim());
    const query = encodeURIComponent(placeName || coordinates);
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    let mapUrl;
    if (isIOS) {
      mapUrl = 'https://maps.apple.com/?q=' + query + '&ll=' + lat + ',' + lng;
    } else {
      mapUrl = 'https://www.google.com/maps/search/?api=1&query=' + lat + ',' + lng;
    }
    openLink(mapUrl);
  };


  const copyToClipboard = async (text, fieldName) => {
    
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textArea = document.createElement('textarea');
        textArea.value = text;
        textArea.style.position = 'fixed';
        textArea.style.left = '-999999px';
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
      }
      setCopiedField(fieldName);
      setTimeout(() => setCopiedField(null), 2000);
    } catch (error) {
      console.error('Copy failed:', error);
      if (showAlert) {
        showAlert('Не удалось скопировать');
      }
    }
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

  // Swipe handlers (refs to avoid re-renders during touch)
  const minSwipeDistance = 50;

  const onTouchStart = (e) => {
    touchEndRef.current = null;
    touchStartRef.current = e.targetTouches[0].clientX;
  };

  const onTouchMove = (e) => {
    touchEndRef.current = e.targetTouches[0].clientX;
  };

  const onTouchEnd = (e) => {
    if (touchStartRef.current === null) return;

    // If touchEnd is null, it was a tap (no movement)
    if (touchEndRef.current === null) {
      openFullscreen(e);
      touchStartRef.current = null;
      return;
    }

    const distance = touchStartRef.current - touchEndRef.current;
    const isLeftSwipe = distance > minSwipeDistance;
    const isRightSwipe = distance < -minSwipeDistance;

    if (isLeftSwipe && place?.media?.length > 1) {
      nextMedia();
      hapticFeedback("light");
    } else if (isRightSwipe && place?.media?.length > 1) {
      prevMedia();
      hapticFeedback("light");
    } else {
      // Small movement, treat as tap
      openFullscreen(e);
    }

    touchStartRef.current = null;
    touchEndRef.current = null;
  };

  // Open fullscreen mode
  const openFullscreen = (e) => {
    // Don't open fullscreen if clicking on video controls
    if (e.target.tagName === 'VIDEO' && e.target.controls) {
      return;
    }
    
    setIsFullscreen(true);
  };

  // Close fullscreen mode
  const closeFullscreen = () => {
    
    setIsFullscreen(false);
  };

  const CopyButton = ({ text, fieldName, className = '' }) => (
    <button
      onClick={(e) => {
        e.stopPropagation();
        copyToClipboard(text, fieldName);
      }}
      className={`p-1.5 rounded-lg hover:bg-gray-100 active:bg-gray-200 transition-colors ${className}`}
      title="Копировать"
    >
      {copiedField === fieldName ? (
        <Check className="w-4 h-4 text-green-500" />
      ) : (
        <Copy className="w-4 h-4 text-gray-400" />
      )}
    </button>
  );

  // Fullscreen Modal Component with Swiper
  const FullscreenModal = () => {
    const getMediaUrl = (url) => {
      return url.startsWith('/') ? window.location.origin + url : url;
    };

    // Build media list - include cover_image if no media array
    const mediaList = place?.media?.length > 0
      ? place.media
      : (place?.cover_image ? [{ type: 'image', url: place.cover_image }] : []);

    if (mediaList.length === 0) return null;

    return (
      <div className="fixed inset-0 z-50 bg-black" onDoubleClick={closeFullscreen}>
        {/* Hide navigation arrows on mobile and tablets */}
        <style>{`
          @media (max-width: 1024px) {
            .fullscreen-swiper .swiper-button-next,
            .fullscreen-swiper .swiper-button-prev {
              display: none !important;
            }
          }
          .fullscreen-swiper .swiper-slide { z-index: 1 !important; background: black !important; } .fullscreen-swiper .swiper-slide-active { z-index: 2 !important; } .fullscreen-swiper .swiper-wrapper { background: black; } .fullscreen-swiper {
            --swiper-transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);
          }
        `}</style>

        {/* Media counter */}
        {mediaList.length > 1 && (
          <div className="absolute top-4 left-4 z-20 bg-black/50 px-3 py-1 rounded-full text-white text-sm">
            {currentMediaIndex + 1} / {mediaList.length}
          </div>
        )}

        {/* Swiper */}
        <Swiper
          modules={[Pagination, Navigation, Keyboard, EffectFade]}
          pagination={{ clickable: true }}
          navigation={true}
          keyboard={{ enabled: true }}
          speed={1200}
          effect="fade"
          fadeEffect={{ crossFade: true }}
          simulateTouch={true}
          initialSlide={currentMediaIndex}
          onSlideChange={(swiper) => {
            setCurrentMediaIndex(swiper.activeIndex);
            
          }}
          className="w-full h-full fullscreen-swiper"
          style={{
            '--swiper-pagination-color': '#fff',
            '--swiper-pagination-bullet-inactive-color': 'rgba(255,255,255,0.5)',
            '--swiper-navigation-color': '#fff',
            '--swiper-navigation-size': '30px'
          }}
        >
          {mediaList.map((media, index) => (
            <SwiperSlide key={index} className="flex items-center justify-center">
              <div className="w-full h-full flex items-center justify-center">
                {media.type === 'video' ? (
                  media.url.includes('youtube.com') || media.url.includes('youtu.be') ? (
                    <div className="relative w-full h-full flex items-center justify-center" style={{ minHeight: "300px" }}>
                      <iframe
                        src={media.url.replace('watch?v=', 'embed/').replace('youtu.be/', 'youtube.com/embed/')}
                        className="w-full"
                        style={{ aspectRatio: "16/9", maxHeight: "80vh" }}
                        frameBorder="0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                        allowFullScreen
                      />
                      {/* Swipe zones по краям */}
                      <div className="absolute top-0 left-0 w-20 h-full z-20 cursor-pointer" style={{ touchAction: 'pan-x' }} />
                      <div className="absolute top-0 right-0 w-20 h-full z-20 cursor-pointer" style={{ touchAction: 'pan-x' }} />
                    </div>
                  ) : (
                    <div className="relative w-full h-full flex items-center justify-center">
                      <video
                        src={getMediaUrl(media.url)}
                        poster={media.thumbnail ? getMediaUrl(media.thumbnail) : undefined}
                        className="max-w-full max-h-full object-contain"
                        controls
                        playsInline
                        webkit-playsinline="true"
                      >
                        <source src={getMediaUrl(media.url)} type="video/mp4" />
                      </video>
                    </div>
                  )
                ) : (
                  <img
                    src={getMediaUrl(media.url)}
                    alt={place.name}
                    className="max-w-full max-h-full object-contain"
                    onDoubleClick={closeFullscreen}
                  />
                )}
              </div>
            </SwiperSlide>
          ))}
        </Swiper>
      </div>
    );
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

  const getMediaUrl = (url) => {
    return url.startsWith('/') ? window.location.origin + url : url;
  };

  return (
    <div className="min-h-screen pb-6">
      {/* Fullscreen Modal */}
      {isFullscreen && <FullscreenModal />}

      {/* Media Gallery */}
      <div
        className={`relative ${isFullscreen ? "invisible" : ""}`}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        {place.media?.length > 0 ? (
          <div className="relative h-64" onClick={openFullscreen}>
            {currentMedia.type === 'video' ? (
              currentMedia.url.includes('youtube.com') || currentMedia.url.includes('youtu.be') ? (
                <div className="relative w-full h-full bg-black cursor-pointer" onClick={openFullscreen}>
                  {/* YouTube thumbnail with play button - click to open fullscreen */}
                  {(() => {
                    // Extract video ID for thumbnail
                    const videoId = currentMedia.url.includes('youtu.be/')
                      ? currentMedia.url.split('youtu.be/')[1]?.split('?')[0]
                      : currentMedia.url.split('v=')[1]?.split('&')[0];
                    const thumbnailUrl = videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : null;
                    return (
                      <>
                        {thumbnailUrl && (
                          <img
                            src={thumbnailUrl}
                            alt={place.name}
                            className="w-full h-full object-cover"
                          />
                        )}
                        <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                          <div className="w-16 h-16 bg-red-600 rounded-full flex items-center justify-center">
                            <Play className="w-8 h-8 text-white ml-1" />
                          </div>
                        </div>
                      </>
                    );
                  })()}
                </div>
              ) : (
                <div className="relative w-full h-full bg-black flex items-center justify-center">
                  {/* Video thumbnail with play button */}
                  {currentMedia.thumbnail ? (
                    <>
                      <img
                        src={getMediaUrl(currentMedia.thumbnail)}
                        alt={place.name}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                        <div className="w-16 h-16 bg-white/90 rounded-full flex items-center justify-center">
                          <Play className="w-8 h-8 text-gray-800 ml-1" />
                        </div>
                      </div>
                    </>
                  ) : (
                    <video
                      src={getMediaUrl(currentMedia.url)}
                      className="w-full h-full object-contain"
                      controls
                      playsInline
                      webkit-playsinline="true"
                      preload="none"
                    >
                      <source src={getMediaUrl(currentMedia.url)} type="video/mp4" />
                    </video>
                  )}
                </div>
              )
            ) : (
              <img
                src={getMediaUrl(currentMedia.url)}
                alt={place.name}
                className="w-full h-full object-cover cursor-pointer" onClick={openFullscreen}
              />
            )}

            {/* Dots indicator - no arrows */}
            {place.media.length > 1 && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5">
                {place.media.map((_, index) => (
                  <button
                    key={index}
                    onClick={(e) => {
                      e.stopPropagation();
                      setCurrentMediaIndex(index);
                    }}
                    className={`w-2 h-2 rounded-full transition-all ${
                      index === currentMediaIndex ? 'bg-white w-4' : 'bg-white/50'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        ) : place.cover_image ? (
          <div className="relative h-64" onClick={openFullscreen}>
            <img
              src={getMediaUrl(place.cover_image)}
              alt={place.name}
              className="w-full h-full object-cover cursor-pointer" onClick={openFullscreen}
              onError={(e) => {
                const div = e.target.parentElement;
                div.textContent = place.category_icon || '📍';
                div.style.display = 'flex';
                div.style.alignItems = 'center';
                div.style.justifyContent = 'center';
                div.style.fontSize = '2rem';
                div.style.background = '#f3f4f6';
                e.target.style.display = 'none';
              }}
            />
          </div>
        ) : (
          <div className="h-32 bg-gray-50">
            <span className="text-5xl">{place.category_icon}</span>
          </div>
        )}

        {/* Favorite button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleToggleFavorite();
          }}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          className="absolute bottom-4 right-4 p-2 touch-manipulation"
        >
          <Heart
            className={`w-7 h-7 drop-shadow-lg ${isFavorite ? 'fill-red-500 text-red-500' : 'text-white fill-white/30'}`}
          />
        </button>
      </div>

      {/* Content */}
      <div className="p-4">
        {/* Breadcrumb */}
        <div className="flex items-center gap-1 text-sm text-gray-500 mb-2 flex-wrap">
          <span>{place.country_flag}</span>
          <span>{place.country_name}</span>
          <span>•</span>
          <span>{place.city_name}</span>
          {(place.district_name || place.district) && (
            <>
              <span>•</span>
              <span>{place.district_name || place.district}</span>
            </>
          )}
          {place.category_name && (
            <>
              <span>•</span>
              <span style={{ color: place.category_color }}>{place.category_name}</span>
            </>
          )}
        </div>

        {/* Title */}
        <div className="mb-2">
          <h1 className="text-2xl font-bold text-dark">{place.name}</h1>
        </div>
        {/* Alternative names */}
        {((place.name_en && place.name_en !== place.name) || (place.name_local && place.name_local !== place.name)) && (
          <div className="text-sm text-gray-500 mb-4">
            {place.name_en && place.name_en !== place.name && <span>{place.name_en}</span>}
            {place.name_en && place.name_en !== place.name && place.name_local && place.name_local !== place.name && <span> • </span>}
            {place.name_local && place.name_local !== place.name && <span>{place.name_local}</span>}
          </div>
        )}

        {/* Description */}
        {place.description && (
          <p className="text-gray-600 mb-6 whitespace-pre-line">{place.description}</p>
        )}

        {/* Info cards */}
        <div className="space-y-3 mb-6">
          {(place.address || place.address_en || place.address_local) && (
            <div className="card p-4 flex items-start gap-3">
              <MapPin className="w-5 h-5 text-primary-500 flex-shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-gray-500">Адрес</p>
                  <CopyButton
                    text={[place.address, place.address_en, place.address_local].filter(Boolean).join('\n')}
                    fieldName="address"
                  />
                </div>
                {place.address && <p className="text-dark">{place.address}</p>}
                {place.address_en && place.address_en !== place.address && <p className="text-gray-500 text-sm">{place.address_en}</p>}
                {place.address_local && place.address_local !== place.address && place.address_local !== place.address_en && <p className="text-gray-500 text-sm">{place.address_local}</p>}
                {place.coordinates && (
                  <div className="flex items-center gap-2 mt-1">
                    <button
                      onClick={() => handleMapClick(place.coordinates, place.name)}
                      className="text-primary-500 text-sm flex items-center gap-1"
                    >
                      Открыть на карте <ExternalLink className="w-3 h-3" />
                    </button>
                    <CopyButton text={place.coordinates} fieldName="coordinates" />
                  </div>
                )}
              </div>
            </div>
          )}

          {(place.district_name || place.district) && (
            <div className="card p-4 flex items-start gap-3">
              <MapPin className="w-5 h-5 text-purple-500 flex-shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-gray-500">Район</p>
                  <CopyButton
                    text={[place.district_name || place.district, place.district_name_en || place.district_en, place.district_name_local || place.district_local].filter(Boolean).join('\n')}
                    fieldName="district"
                  />
                </div>
                {(place.district_name || place.district) && <p className="text-dark">{place.district_name || place.district}</p>}
                {(place.district_name_en || place.district_en) && <p className="text-gray-500 text-sm">{place.district_name_en || place.district_en}</p>}
                {(place.district_name_local || place.district_local) && <p className="text-gray-500 text-sm">{place.district_name_local || place.district_local}</p>}
              </div>
            </div>
          )}

          {place.phone && (
            <div className="card p-4 flex items-start gap-3">
              <Phone className="w-5 h-5 text-primary-500 flex-shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-gray-500">Телефон</p>
                  <CopyButton text={place.phone} fieldName="phone" />
                </div>
                <a href={`tel:${place.phone}`} className="text-dark">{place.phone}</a>
              </div>
            </div>
          )}

          {place.website && (
            <div className="card p-4 flex items-start gap-3">
              <Globe className="w-5 h-5 text-primary-500 flex-shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-gray-500">Сайт</p>
                  <CopyButton text={place.website} fieldName="website" />
                </div>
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
                <div key={link.id} className="card w-full p-4 flex items-center justify-between">
                  <button
                    onClick={() => handleLinkClick(link.url)}
                    className="flex items-center gap-3 flex-1 min-w-0"
                  >
                    {link.icon && <span className="text-xl">{link.icon}</span>}
                    <span className="text-dark truncate">{link.title}</span>
                  </button>
                  <div className="flex items-center gap-1">
                    <CopyButton text={link.url} fieldName={`link-${link.id}`} />
                    <ExternalLink
                      className="w-4 h-4 text-gray-400 cursor-pointer"
                      onClick={() => handleLinkClick(link.url)}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PlacePage;
