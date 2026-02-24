import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Globe, MapPin, Utensils, Hotel, ShoppingBag, Sparkles, Check, Briefcase, Star } from 'lucide-react';
import { getTiers } from '../api';

const SubscriptionWall = ({ user }) => {
  const navigate = useNavigate();
  const [tiers, setTiers] = useState([]);
  const [selectedTier, setSelectedTier] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadTiers();
  }, []);

  const loadTiers = async () => {
    try {
      const response = await getTiers(user?.telegramId);
      const tiersData = response.data;
      setTiers(tiersData);
      // Select the middle tier by default (1 год)
      if (tiersData.length > 0) {
        setSelectedTier(tiersData[1] || tiersData[0]);
      }
    } catch (error) {
      console.error('Failed to load tiers:', error);
      // Fallback tiers
      const fallbackTiers = [
        { id: 1, name: '3 месяца', code: 'tier_1', price: 1990, months: 3, has_vip_access: false },
        { id: 2, name: '1 год', code: 'tier_2', price: 2990, months: 12, has_vip_access: false },
        { id: 3, name: '1 год + Business', code: 'tier_3', price: 3990, months: 12, has_vip_access: true },
      ];
      setTiers(fallbackTiers);
      setSelectedTier(fallbackTiers[1]);
    } finally {
      setLoading(false);
    }
  };

  const features = [
    { icon: Globe, text: 'Гиды по всем странам' },
    { icon: MapPin, text: 'Достопримечательности' },
    { icon: Utensils, text: 'Рестораны и кафе' },
    { icon: Hotel, text: 'Отели и жильё' },
    { icon: ShoppingBag, text: 'Шопинг и магазины' },
    { icon: Sparkles, text: 'Личные рекомендации' },
  ];

  const getTierIcon = (tier) => {
    if (tier.has_vip_access) return Briefcase;
    if ((tier.months && tier.months >= 12) || (tier.days && tier.days >= 365)) return Star;
    return Check;
  };

  const formatDuration = (tier) => {
    // Try months first, then days
    if (tier.months) {
      if (tier.months === 3) return '3 месяца';
      if (tier.months === 6) return '6 месяцев';
      if (tier.months === 12) return '1 год';
      if (tier.months === 24) return '2 года';
      return `${tier.months} мес.`;
    }
    if (tier.days) {
      if (tier.days === 90) return '3 месяца';
      if (tier.days === 180) return '6 месяцев';
      if (tier.days === 365) return '1 год';
      if (tier.days === 730) return '2 года';
      return `${tier.days} дней`;
    }
    // Fallback: parse from name
    return tier.name || '';
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-500 via-primary-600 to-primary-700 p-4 flex flex-col overflow-x-hidden">
      {/* Header */}
      <div className="text-center pt-6 pb-4 animate-fade-in">
        <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-3">
          <Globe className="w-8 h-8 text-white" />
        </div>
        <h1 className="text-2xl font-bold text-white mb-1">Travel Book</h1>
        <p className="text-primary-100 text-sm">Ваш персональный гид по миру</p>
      </div>

      {/* Features */}
      <div className="bg-white rounded-2xl p-4 mb-4 animate-slide-up">
        <h2 className="text-base font-semibold text-dark mb-3">Что вы получите:</h2>
        <ul className="grid grid-cols-2 gap-2">
          {features.map((feature, index) => (
            <li key={index} className="flex items-start gap-2">
              <div className="w-8 h-8 bg-primary-50 rounded-lg flex items-center justify-center flex-shrink-0">
                <feature.icon className="w-4 h-4 text-primary-500" />
              </div>
              <span className="text-gray-700 text-xs leading-tight pt-1">{feature.text}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Tiers */}
      <div className="space-y-3 mb-4 animate-slide-up" style={{ animationDelay: '0.1s' }}>
        <h2 className="text-white font-semibold text-center mb-2">Выберите тариф:</h2>
        {loading ? (
          <div className="flex justify-center py-4">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white"></div>
          </div>
        ) : (
          tiers.map((tier) => {
            const TierIcon = getTierIcon(tier);
            const isSelected = selectedTier?.id === tier.id;
            const isVip = tier.has_vip_access;

            return (
              <button
                key={tier.id}
                onClick={() => setSelectedTier(tier)}
                className={`w-full p-4 rounded-2xl transition-all duration-200 ${
                  isSelected
                    ? isVip
                      ? 'bg-gradient-to-r from-amber-400 to-amber-500 shadow-lg scale-[1.02]'
                      : 'bg-white shadow-lg scale-[1.02]'
                    : 'bg-white/90 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                        isVip
                          ? isSelected
                            ? 'bg-amber-600/20'
                            : 'bg-amber-100'
                          : isSelected
                          ? 'bg-primary-100'
                          : 'bg-gray-100'
                      }`}
                    >
                      <TierIcon
                        className={`w-5 h-5 ${
                          isVip
                            ? isSelected
                              ? 'text-white'
                              : 'text-amber-500'
                            : isSelected
                            ? 'text-primary-600'
                            : 'text-gray-500'
                        }`}
                      />
                    </div>
                    <div className="text-left">
                      <p
                        className={`font-semibold ${
                          isVip && isSelected ? 'text-white' : 'text-gray-900'
                        }`}
                      >
                        {tier.name}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p
                      className={`text-xl font-bold ${
                        isVip && isSelected ? 'text-white' : 'text-gray-900'
                      }`}
                    >
                      {Math.round(tier.price).toLocaleString('ru-RU')}₽
                    </p>
                  </div>
                </div>
                {isVip && (
                  <div
                    className={`mt-2 pt-2 border-t ${
                      isSelected ? 'border-amber-300/30' : 'border-amber-200'
                    }`}
                  >
                    <p
                      className={`text-xs ${
                        isSelected ? 'text-amber-100' : 'text-amber-600'
                      }`}
                    >
                      Включает выставки, мероприятия и эксклюзивные места
                    </p>
                  </div>
                )}
              </button>
            );
          })
        )}
      </div>

      {/* CTA */}
      <div className="mt-auto safe-bottom animate-slide-up" style={{ animationDelay: '0.2s' }}>
        <button
          onClick={() => navigate(`/payment?tier=${selectedTier?.id}`)}
          disabled={!selectedTier || loading}
          className="w-full bg-secondary-400 hover:bg-secondary-500 text-white font-semibold py-4 px-6 rounded-2xl shadow-lg transition-all duration-200 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {selectedTier
            ? `Оформить за ${Math.round(selectedTier.price).toLocaleString('ru-RU')}₽`
            : 'Выберите тариф'}
        </button>

        {user && (
          <p className="text-center text-primary-100 text-sm mt-3">
            Привет, {user.firstName}!
          </p>
        )}

        <p className="text-center text-primary-200/70 text-xs mt-4 px-4">
          Разработано: <a href="https://lanaaihelper.ru" target="_blank" rel="noopener noreferrer" className="underline">Lana AI Helper</a> ↗
        </p>
      </div>
    </div>
  );
};

export default SubscriptionWall;
