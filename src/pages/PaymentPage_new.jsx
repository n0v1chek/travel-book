import { useEffect, useState, useCallback } from 'react';
import { useNavigate, useSearchParams, Routes, Route } from 'react-router-dom';
import { Check, CreditCard, Shield, Clock, Sparkles, AlertCircle, Crown, ArrowLeft } from 'lucide-react';
import { getSubscriptionInfo, createPayment, getPaymentStatus, getMe, getTiers } from '../api';
import { useTelegram } from '../hooks/useTelegram';

const PaymentPage = ({ user, setUser }) => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { setBackButton, hideBackButton, hapticFeedback, showAlert } = useTelegram();
  const [subscriptionInfo, setSubscriptionInfo] = useState(null);
  const [selectedTier, setSelectedTier] = useState(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState(null);

  const tierId = searchParams.get('tier');

  const handleBack = useCallback(() => {
    navigate('/');
  }, [navigate]);

  useEffect(() => {
    setBackButton(handleBack, true);
    fetchData();

    return () => hideBackButton();
  }, [handleBack, setBackButton, hideBackButton, tierId]);

  const fetchData = async () => {
    try {
      const [infoResponse, tiersResponse] = await Promise.all([
        getSubscriptionInfo(),
        getTiers()
      ]);

      setSubscriptionInfo(infoResponse.data);

      // Find selected tier
      const tiers = tiersResponse.data;
      if (tierId && tiers.length > 0) {
        const tier = tiers.find(t => t.id === parseInt(tierId));
        setSelectedTier(tier || tiers[1] || tiers[0]);
      } else if (tiers.length > 0) {
        setSelectedTier(tiers[1] || tiers[0]);
      }

      // Auto-select first provider if available
      if (infoResponse.data.providers?.length > 0) {
        setSelectedProvider(infoResponse.data.providers[0].id);
      }
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handlePayment = async () => {
    if (!selectedProvider) {
      showAlert('Выберите способ оплаты');
      return;
    }

    if (!selectedTier) {
      showAlert('Тариф не выбран');
      return;
    }

    hapticFeedback('medium');
    setProcessing(true);

    try {
      const response = await createPayment(selectedProvider, selectedTier.id);
      const { confirmationUrl, paymentId } = response.data;

      if (confirmationUrl) {
        window.location.href = confirmationUrl;
      } else {
        showAlert('Не удалось создать платёж. Попробуйте позже.');
      }
    } catch (error) {
      console.error('Payment error:', error);
      const errorMessage = error.response?.data?.error || 'Произошла ошибка. Попробуйте позже.';
      showAlert(errorMessage);
    } finally {
      setProcessing(false);
    }
  };

  const formatDays = (days) => {
    if (days === 90) return '3 месяца';
    if (days === 365) return '1 год';
    if (days === 730) return '2 года';
    return `${days} дней`;
  };

  const features = selectedTier?.has_vip_access
    ? [
        'Доступ ко ВСЕМ странам и городам',
        'Подробные описания мест',
        'Фото и видео контент',
        'Личные рекомендации автора',
        'Избранное и поиск',
        'Обновления контента',
        'VIP-категории с эксклюзивными местами',
        'Приоритетная поддержка',
      ]
    : [
        'Доступ ко всем странам и городам',
        'Подробные описания мест',
        'Фото и видео контент',
        'Личные рекомендации автора',
        'Избранное и поиск',
        'Обновления контента',
      ];

  if (loading) {
    return (
      <div className="min-h-screen p-4">
        <div className="h-32 skeleton rounded-2xl mb-4" />
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-12 skeleton rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  // Payment system not configured
  if (!subscriptionInfo?.isConfigured) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-yellow-50 to-white p-4 flex flex-col">
        <div className="text-center mb-6 pt-8">
          <div className="w-16 h-16 bg-yellow-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-8 h-8 text-yellow-600" />
          </div>
          <h1 className="text-2xl font-bold text-dark mb-2">Оплата временно недоступна</h1>
          <p className="text-gray-500">Платёжная система настраивается</p>
        </div>

        <div className="card p-6 mb-6">
          <h3 className="font-semibold text-dark mb-3">Travel Book Premium</h3>
          <p className="text-gray-600 text-sm">
            Скоро здесь будет возможность оформить подписку. Следите за обновлениями в нашем боте!
          </p>
        </div>

        <div className="card p-6 flex-1">
          <h3 className="font-semibold text-dark mb-4">Что входит в подписку:</h3>
          <ul className="space-y-3">
            {features.map((feature, index) => (
              <li key={index} className="flex items-center gap-3">
                <div className="w-6 h-6 bg-gray-100 rounded-full flex items-center justify-center flex-shrink-0">
                  <Check className="w-4 h-4 text-gray-400" />
                </div>
                <span className="text-gray-600">{feature}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-6 text-center">
          <p className="text-sm text-gray-500">
            Вопросы? Напишите нам в бота
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 to-white p-4">
      {/* Back button */}
      <button
        onClick={() => navigate('/')}
        className="flex items-center gap-2 text-gray-500 mb-4"
      >
        <ArrowLeft className="w-5 h-5" />
        <span>Назад</span>
      </button>

      {/* Header */}
      <div className="text-center mb-6">
        <div className={`w-16 h-16 ${selectedTier?.has_vip_access ? 'bg-amber-100' : 'bg-primary-100'} rounded-full flex items-center justify-center mx-auto mb-4`}>
          {selectedTier?.has_vip_access ? (
            <Crown className="w-8 h-8 text-amber-500" />
          ) : (
            <Sparkles className="w-8 h-8 text-primary-500" />
          )}
        </div>
        <h1 className="text-2xl font-bold text-dark mb-1">
          {selectedTier?.has_vip_access ? 'Travel Book VIP' : 'Travel Book Premium'}
        </h1>
        <p className="text-gray-500">
          {selectedTier?.name || 'Подписка'}
        </p>
      </div>

      {/* Price card */}
      <div className={`card p-6 mb-6 ${selectedTier?.has_vip_access ? 'bg-gradient-to-r from-amber-50 to-amber-100 border-amber-200' : ''}`}>
        <div className="flex items-baseline justify-center gap-1 mb-2">
          <span className="text-4xl font-bold text-dark">
            {selectedTier?.price?.toLocaleString('ru-RU') || subscriptionInfo?.price}
          </span>
          <span className="text-xl text-gray-400">₽</span>
        </div>
        <div className="flex items-center justify-center gap-2 text-gray-500">
          <Clock className="w-4 h-4" />
          <span>на {formatDays(selectedTier?.days || subscriptionInfo?.days)}</span>
        </div>
        {selectedTier?.has_vip_access && (
          <div className="mt-3 text-center">
            <span className="inline-flex items-center gap-1 text-amber-600 text-sm font-medium">
              <Crown className="w-4 h-4" />
              Включает VIP-доступ
            </span>
          </div>
        )}
      </div>

      {/* Payment providers */}
      {subscriptionInfo?.providers?.length > 1 && (
        <div className="mb-6">
          <h3 className="font-semibold text-dark mb-3">Способ оплаты</h3>
          <div className="space-y-2">
            {subscriptionInfo.providers.map((provider) => (
              <button
                key={provider.id}
                onClick={() => {
                  hapticFeedback('light');
                  setSelectedProvider(provider.id);
                }}
                className={`card w-full p-4 flex items-center gap-3 transition-all ${
                  selectedProvider === provider.id
                    ? 'ring-2 ring-primary-500 bg-primary-50'
                    : ''
                }`}
              >
                <span className="text-2xl">{provider.icon}</span>
                <span className="text-dark font-medium">{provider.name}</span>
                {selectedProvider === provider.id && (
                  <Check className="w-5 h-5 text-primary-500 ml-auto" />
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Features */}
      <div className="card p-6 mb-6">
        <h3 className="font-semibold text-dark mb-4">Что входит:</h3>
        <ul className="space-y-3">
          {features.map((feature, index) => (
            <li key={index} className="flex items-center gap-3">
              <div className={`w-6 h-6 ${
                selectedTier?.has_vip_access && index >= 6
                  ? 'bg-amber-100'
                  : 'bg-green-100'
              } rounded-full flex items-center justify-center flex-shrink-0`}>
                <Check className={`w-4 h-4 ${
                  selectedTier?.has_vip_access && index >= 6
                    ? 'text-amber-600'
                    : 'text-green-600'
                }`} />
              </div>
              <span className="text-gray-700">{feature}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Security note */}
      <div className="flex items-center gap-3 text-sm text-gray-500 mb-6 px-2">
        <Shield className="w-5 h-5 text-gray-400 flex-shrink-0" />
        <p>Безопасная оплата. Данные карты защищены.</p>
      </div>

      {/* CTA */}
      <button
        onClick={handlePayment}
        disabled={processing || !selectedProvider}
        className={`w-full py-4 text-lg rounded-2xl font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
          selectedTier?.has_vip_access
            ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-white hover:from-amber-500 hover:to-amber-600'
            : 'btn btn-primary'
        }`}
      >
        {processing ? (
          <span className="flex items-center gap-2 justify-center">
            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            Обработка...
          </span>
        ) : (
          <span className="flex items-center gap-2 justify-center">
            <CreditCard className="w-5 h-5" />
            Оплатить {selectedTier?.price?.toLocaleString('ru-RU') || subscriptionInfo?.price}₽
          </span>
        )}
      </button>

      {/* Terms */}
      <p className="text-xs text-gray-400 text-center mt-4 px-4">
        Нажимая "Оплатить", вы принимаете условия оферты и политики конфиденциальности
      </p>
    </div>
  );
};

// Payment success page
const PaymentSuccess = ({ setUser }) => {
  const navigate = useNavigate();
  const { hideBackButton } = useTelegram();

  useEffect(() => {
    hideBackButton();

    const refreshUser = async () => {
      try {
        const response = await getMe();
        setUser(response.data.user);
      } catch (error) {
        console.error('Failed to refresh user:', error);
      }
    };

    refreshUser();
  }, []);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-gradient-to-br from-green-50 to-white">
      <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mb-6">
        <Check className="w-10 h-10 text-green-600" />
      </div>
      <h1 className="text-2xl font-bold text-dark mb-2">Оплата прошла успешно!</h1>
      <p className="text-gray-500 text-center mb-8">
        Спасибо за покупку! Теперь вам доступен весь контент Travel Book.
      </p>
      <button
        onClick={() => navigate('/')}
        className="btn btn-primary"
      >
        Начать путешествие
      </button>
    </div>
  );
};

const PaymentRouter = ({ user, setUser }) => {
  return (
    <Routes>
      <Route path="/" element={<PaymentPage user={user} setUser={setUser} />} />
      <Route path="/success" element={<PaymentSuccess setUser={setUser} />} />
    </Routes>
  );
};

export default PaymentRouter;
