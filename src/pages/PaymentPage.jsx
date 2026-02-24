import { useEffect, useState, useCallback } from 'react';
import { useNavigate, Routes, Route, useSearchParams } from 'react-router-dom';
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
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [showTerms, setShowTerms] = useState(null); // 'offer' or 'privacy'

  const handleBack = useCallback(() => {
    navigate('/');
  }, [navigate]);

  useEffect(() => {
    setBackButton(handleBack, true);
    fetchData();

    return () => hideBackButton();
  }, [handleBack, setBackButton, hideBackButton]);

  const fetchData = async () => {
    try {
      const [subInfoResponse, tiersResponse] = await Promise.all([
        getSubscriptionInfo(),
        getTiers()
      ]);

      setSubscriptionInfo(subInfoResponse.data);

      // Auto-select first provider if available
      if (subInfoResponse.data.providers?.length > 0) {
        setSelectedProvider(subInfoResponse.data.providers[0].id);
      }

      // Get tier from URL params
      const tierId = searchParams.get('tier');
      if (tierId && tiersResponse.data) {
        const tier = tiersResponse.data.find(t => t.id === parseInt(tierId));
        if (tier) {
          setSelectedTier(tier);
        } else if (tiersResponse.data.length > 0) {
          // Fallback to first tier
          setSelectedTier(tiersResponse.data[0]);
        }
      } else if (tiersResponse.data?.length > 0) {
        // If no tier in URL, use first tier
        setSelectedTier(tiersResponse.data[0]);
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

    if (!termsAccepted) {
      showAlert('Примите условия оферты и политики конфиденциальности');
      return;
    }

    hapticFeedback('medium');
    setProcessing(true);

    try {
      const response = await createPayment(selectedProvider, selectedTier?.id);
      const { confirmationUrl, paymentId } = response.data;

      if (confirmationUrl) {
        // Open payment page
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

  const getDaysLabel = (days) => {
    if (!days) return '';
    if (days >= 365) return '1 год';
    if (days >= 90) return '3 месяца';
    if (days >= 30) return '1 месяц';
    return `${days} дней`;
  };

  const features = [
    'Доступ ко всем странам и городам',
    'Подробные описания мест',
    'Фото и видео контент',
    'Личные рекомендации автора',
    'Избранное и поиск',
    'Обновления контента весь год',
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
        {/* Header */}
        <div className="text-center mb-6 pt-8">
          <div className="w-16 h-16 bg-yellow-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-8 h-8 text-yellow-600" />
          </div>
          <h1 className="text-2xl font-bold text-dark mb-2">Оплата временно недоступна</h1>
          <p className="text-gray-500">Платёжная система настраивается</p>
        </div>

        {/* Info card */}
        <div className="card p-6 mb-6">
          <h3 className="font-semibold text-dark mb-3">Travel Book Premium</h3>
          <div className="flex items-baseline gap-1 mb-4">
            <span className="text-3xl font-bold text-dark">{subscriptionInfo?.price}</span>
            <span className="text-lg text-gray-400">₽</span>
            <span className="text-gray-500 ml-2">/ {subscriptionInfo?.days} дней</span>
          </div>

          <p className="text-gray-600 text-sm">
            Скоро здесь будет возможность оформить подписку. Следите за обновлениями в нашем боте!
          </p>
        </div>

        {/* Features preview */}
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

        {/* Contact */}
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
      {/* Header */}
      <div className="text-center mb-6 pt-4">
        <div className="w-16 h-16 bg-primary-100 rounded-full flex items-center justify-center mx-auto mb-4">
          {selectedTier?.has_vip_access ? (
            <Crown className="w-8 h-8 text-yellow-500" />
          ) : (
            <Sparkles className="w-8 h-8 text-primary-500" />
          )}
        </div>
        <h1 className="text-2xl font-bold text-dark mb-1">
          {selectedTier?.name || 'Travel Book Premium'}
        </h1>
        <p className="text-gray-500">
          {selectedTier?.has_vip_access ? 'Полный доступ + VIP категории' : `Полный доступ на ${getDaysLabel(selectedTier?.days)}`}
        </p>
      </div>

      {/* Price card */}
      <div className="card p-6 mb-6">
        <div className="flex items-baseline justify-center gap-1 mb-2">
          <span className="text-4xl font-bold text-dark">{selectedTier ? parseInt(selectedTier.price) : subscriptionInfo?.price}</span>
          <span className="text-xl text-gray-400">₽</span>
        </div>
        <div className="flex items-center justify-center gap-2 text-gray-500">
          <Clock className="w-4 h-4" />
          <span>{getDaysLabel(selectedTier?.days || subscriptionInfo?.days)}</span>
        </div>
        {selectedTier?.has_vip_access && (
          <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-center gap-2 text-yellow-600">
            <Crown className="w-4 h-4" />
            <span className="text-sm font-medium">VIP доступ включён</span>
          </div>
        )}
      </div>

      {/* Change tier link */}
      <button
        onClick={() => navigate('/')}
        className="flex items-center justify-center gap-2 text-sm text-primary-500 mb-4 w-full"
      >
        <ArrowLeft className="w-4 h-4" />
        Выбрать другой тариф
      </button>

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
              <div className="w-6 h-6 bg-green-100 rounded-full flex items-center justify-center flex-shrink-0">
                <Check className="w-4 h-4 text-green-600" />
              </div>
              <span className="text-gray-700">{feature}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Security note */}
      <div className="flex items-center gap-3 text-sm text-gray-500 mb-4 px-2">
        <Shield className="w-5 h-5 text-gray-400 flex-shrink-0" />
        <p>Безопасная оплата. Данные карты защищены.</p>
      </div>

      {/* Terms acceptance */}
      <label className="flex items-start gap-3 mb-6 px-2 cursor-pointer">
        <input
          type="checkbox"
          checked={termsAccepted}
          onChange={(e) => setTermsAccepted(e.target.checked)}
          className="w-5 h-5 mt-0.5 rounded border-gray-300 text-primary-500 focus:ring-primary-500"
        />
        <span className="text-sm text-gray-600">
          Я принимаю условия{' '}
          <button
            type="button"
            onClick={(e) => { e.preventDefault(); setShowTerms('offer'); }}
            className="text-primary-500 underline"
          >
            публичной оферты
          </button>
          {' '}и{' '}
          <button
            type="button"
            onClick={(e) => { e.preventDefault(); setShowTerms('privacy'); }}
            className="text-primary-500 underline"
          >
            политики конфиденциальности
          </button>
        </span>
      </label>

      {/* CTA */}
      <button
        onClick={handlePayment}
        disabled={processing || !selectedProvider || !termsAccepted}
        className="w-full btn btn-primary py-4 text-lg disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {processing ? (
          <span className="flex items-center gap-2 justify-center">
            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            Обработка...
          </span>
        ) : (
          <span className="flex items-center gap-2 justify-center">
            <CreditCard className="w-5 h-5" />
            Оплатить {selectedTier ? parseInt(selectedTier.price) : subscriptionInfo?.price}₽
          </span>
        )}
      </button>

      {/* Terms Modal */}
      {showTerms && (
        <div className="fixed inset-0 bg-black/50 flex items-end z-50">
          <div className="bg-white w-full rounded-t-3xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-gray-100">
              <h3 className="text-lg font-semibold text-dark">
                {showTerms === 'offer' ? 'Публичная оферта' : 'Политика конфиденциальности'}
              </h3>
              <button onClick={() => setShowTerms(null)} className="p-2 text-gray-400">
                ✕
              </button>
            </div>
            <div className="p-4 overflow-y-auto flex-1">
              {showTerms === 'offer' ? (
                <div className="prose prose-sm max-w-none text-gray-600">
                  <h4>Договор-оферта на оказание информационных услуг</h4>

                  <p><strong>1. Общие положения</strong></p>
                  <p>1.1. Настоящий документ является публичной офертой и содержит условия предоставления доступа к информационному сервису Travel Book (далее — Сервис).</p>
                  <p>1.2. Акцептом оферты является оплата подписки на Сервис.</p>

                  <p><strong>2. Предмет договора</strong></p>
                  <p>2.1. Исполнитель предоставляет Заказчику доступ к информационным материалам Сервиса на срок, соответствующий оплаченному периоду подписки.</p>
                  <p>2.2. Информационные материалы включают: описания стран, городов, достопримечательностей, ресторанов и других мест, фото- и видеоконтент, рекомендации автора.</p>

                  <p><strong>3. Стоимость и порядок оплаты</strong></p>
                  <p>3.1. Стоимость подписки указана на странице оплаты и может изменяться.</p>
                  <p>3.2. Оплата производится безналичным способом через платёжные системы.</p>
                  <p>3.3. Доступ предоставляется автоматически после подтверждения оплаты.</p>

                  <p><strong>4. Права и обязанности сторон</strong></p>
                  <p>4.1. Заказчик вправе использовать материалы Сервиса для личных некоммерческих целей.</p>
                  <p>4.2. Запрещается копирование, распространение и публикация материалов без письменного согласия Исполнителя.</p>

                  <p><strong>5. Возврат средств</strong></p>
                  <p>5.1. Возврат денежных средств производится в течение 14 дней с момента оплаты при условии, что услуга не была использована.</p>
                  <p>5.2. Для возврата необходимо обратиться в службу поддержки через бота.</p>

                  <p><strong>6. Ответственность</strong></p>
                  <p>6.1. Исполнитель не несёт ответственности за действия третьих лиц и технические сбои на стороне платёжных систем.</p>
                  <p>6.2. Информация предоставляется «как есть» и носит рекомендательный характер.</p>

                  <p><strong>7. Срок действия</strong></p>
                  <p>7.1. Договор вступает в силу с момента оплаты и действует до окончания оплаченного периода подписки.</p>
                </div>
              ) : (
                <div className="prose prose-sm max-w-none text-gray-600">
                  <h4>Политика конфиденциальности</h4>

                  <p><strong>1. Общие положения</strong></p>
                  <p>1.1. Настоящая Политика описывает порядок обработки персональных данных пользователей сервиса Travel Book.</p>
                  <p>1.2. Используя Сервис, вы соглашаетесь с условиями настоящей Политики.</p>

                  <p><strong>2. Собираемые данные</strong></p>
                  <p>2.1. При использовании Сервиса мы получаем следующие данные из Telegram:</p>
                  <ul>
                    <li>Telegram ID пользователя</li>
                    <li>Имя и фамилия (если указаны в профиле)</li>
                    <li>Имя пользователя (username)</li>
                    <li>Язык интерфейса</li>
                    <li>Наличие Premium-статуса</li>
                  </ul>
                  <p>2.2. Также собираются данные об использовании: избранные места, история платежей.</p>

                  <p><strong>3. Цели обработки</strong></p>
                  <p>3.1. Данные используются для:</p>
                  <ul>
                    <li>Предоставления доступа к Сервису</li>
                    <li>Обработки платежей и управления подпиской</li>
                    <li>Персонализации контента</li>
                    <li>Отправки уведомлений о Сервисе</li>
                    <li>Улучшения качества Сервиса</li>
                  </ul>

                  <p><strong>4. Хранение и защита данных</strong></p>
                  <p>4.1. Данные хранятся на защищённых серверах.</p>
                  <p>4.2. Доступ к данным имеют только уполномоченные лица.</p>
                  <p>4.3. Мы не передаём данные третьим лицам, за исключением случаев, предусмотренных законодательством.</p>

                  <p><strong>5. Права пользователя</strong></p>
                  <p>5.1. Вы имеете право:</p>
                  <ul>
                    <li>Запросить информацию о своих данных</li>
                    <li>Потребовать удаления данных</li>
                    <li>Отозвать согласие на обработку</li>
                  </ul>
                  <p>5.2. Для реализации прав обратитесь в службу поддержки через бота.</p>

                  <p><strong>6. Файлы cookie</strong></p>
                  <p>6.1. Сервис может использовать технические данные сессии для корректной работы.</p>

                  <p><strong>7. Изменения политики</strong></p>
                  <p>7.1. Мы оставляем за собой право изменять настоящую Политику. Актуальная версия всегда доступна в Сервисе.</p>
                </div>
              )}
            </div>
            <div className="p-4 border-t border-gray-100">
              <button
                onClick={() => setShowTerms(null)}
                className="w-full btn btn-primary"
              >
                Закрыть
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Payment success page
const PaymentSuccess = ({ setUser }) => {
  const navigate = useNavigate();
  const { hideBackButton } = useTelegram();

  useEffect(() => {
    hideBackButton();

    // Refresh user data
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
