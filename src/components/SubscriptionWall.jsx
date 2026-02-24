import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Globe, MapPin, Utensils, Hotel, ShoppingBag, Sparkles, Check, Crown, Star } from 'lucide-react';
import { getTiers } from '../api';

const SubscriptionWall = ({ user }) => {
  const navigate = useNavigate();
  const [tiers, setTiers] = useState([]);
  const [selectedTier, setSelectedTier] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchTiers();
  }, []);

  const fetchTiers = async () => {
    try {
      const response = await getTiers();
      setTiers(response.data);
      // Pre-select middle tier (recommended)
      if (response.data.length >= 2) {
        setSelectedTier(response.data[1].id);
      } else if (response.data.length > 0) {
        setSelectedTier(response.data[0].id);
      }
    } catch (error) {
      console.error('Failed to fetch tiers:', error);
    } finally {
      setLoading(false);
    }
  };

  const features = [
    { icon: Globe, text: 'Гиды по всем странам' },
    { icon: MapPin, text: 'Лучшие места и достопримечательности' },
    { icon: Utensils, text: 'Рестораны и кафе' },
    { icon: Hotel, text: 'Отели и жильё' },
    { icon: ShoppingBag, text: 'Шопинг и магазины' },
    { icon: Sparkles, text: 'Личные рекомендации' },
  ];

  const handleContinue = () => {
    if (selectedTier) {
      navigate(`/payment?tier=${selectedTier}`);
    }
  };

  const getDaysLabel = (days) => {
    if (days >= 365) return '1 год';
    if (days >= 90) return '3 месяца';
    if (days >= 30) return '1 месяц';
    return `${days} дней`;
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-500 via-primary-600 to-primary-700 p-4 flex flex-col">
      {/* Header */}
      <div className="text-center pt-6 pb-4 animate-fade-in">
        <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-3">
          <Globe className="w-8 h-8 text-white" />
        </div>
        <h1 className="text-2xl font-bold text-white mb-1">Travel Book</h1>
        <p className="text-primary-100 text-sm">Ваш персональный гид по миру</p>
      </div>

      {/* Tiers */}
      {loading ? (
        <div className="space-y-3 mb-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 skeleton rounded-2xl opacity-30" />
          ))}
        </div>
      ) : (
        <div className="space-y-3 mb-4 animate-slide-up">
          {tiers.map((tier, index) => {
            const isSelected = selectedTier === tier.id;
            const isRecommended = index === 1;
            const isVip = tier.has_vip_access;

            return (
              <button
                key={tier.id}
                onClick={() => setSelectedTier(tier.id)}
                className={`w-full rounded-2xl p-4 text-left transition-all relative ${
                  isSelected
                    ? 'bg-white shadow-xl scale-[1.02]'
                    : 'bg-white/90 hover:bg-white'
                }`}
              >
                {/* Recommended badge */}
                {isRecommended && (
                  <div className="absolute -top-2 left-1/2 -translate-x-1/2 px-3 py-0.5 bg-secondary-400 text-white text-xs font-medium rounded-full">
                    Популярный
                  </div>
                )}

                {/* VIP badge */}
                {isVip && (
                  <div className="absolute -top-2 right-3 px-2 py-0.5 bg-gradient-to-r from-yellow-400 to-orange-400 text-white text-xs font-medium rounded-full flex items-center gap-1">
                    <Crown className="w-3 h-3" /> VIP
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    {/* Radio */}
                    <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                      isSelected ? 'border-primary-500 bg-primary-500' : 'border-gray-300'
                    }`}>
                      {isSelected && <Check className="w-3 h-3 text-white" />}
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-dark">{tier.name}</span>
                        {isVip && <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />}
                      </div>
                      <p className="text-xs text-gray-500">{getDaysLabel(tier.days)} доступа</p>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="flex items-baseline gap-0.5">
                      <span className="text-xl font-bold text-dark">{parseInt(tier.price)}</span>
                      <span className="text-sm text-gray-400">₽</span>
                    </div>
                    {tier.days >= 365 && (
                      <p className="text-xs text-gray-400">
                        ~{Math.round(tier.price / 12)}₽/мес
                      </p>
                    )}
                  </div>
                </div>

                {/* VIP features hint */}
                {isVip && isSelected && (
                  <div className="mt-3 pt-3 border-t border-gray-100">
                    <p className="text-xs text-yellow-600 flex items-center gap-1">
                      <Crown className="w-3 h-3" />
                      Доступ к VIP категориям и эксклюзивному контенту
                    </p>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Features (collapsed) */}
      <div className="bg-white/10 rounded-2xl p-4 mb-4">
        <h3 className="text-white text-sm font-medium mb-2">Что входит:</h3>
        <div className="grid grid-cols-2 gap-2">
          {features.map((feature, index) => (
            <div key={index} className="flex items-center gap-2">
              <feature.icon className="w-4 h-4 text-primary-200" />
              <span className="text-xs text-primary-100">{feature.text}</span>
            </div>
          ))}
        </div>
      </div>

      {/* CTA */}
      <div className="mt-auto safe-bottom animate-slide-up" style={{ animationDelay: '0.2s' }}>
        <button
          onClick={handleContinue}
          disabled={!selectedTier}
          className="w-full bg-secondary-400 hover:bg-secondary-500 text-white font-semibold py-4 px-6 rounded-2xl shadow-lg transition-all duration-200 active:scale-95 disabled:opacity-50"
        >
          Продолжить
        </button>

        {user && (
          <p className="text-center text-primary-100 text-sm mt-4">
            Привет, {user.firstName}!
          </p>
        )}
      </div>
    </div>
  );
};

export default SubscriptionWall;
