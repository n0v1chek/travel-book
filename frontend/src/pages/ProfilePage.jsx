import { useEffect, useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Calendar, Crown, Settings, LogOut, MessageCircle } from 'lucide-react';
import { useTelegram } from '../hooks/useTelegram';
import { getSupportUnreadCount } from '../api';

const ProfilePage = ({ user }) => {
  const navigate = useNavigate();
  const { close } = useTelegram();
  const [unreadSupport, setUnreadSupport] = useState(0);

  const handleBack = useCallback(() => {
    navigate('/');
  }, [navigate]);

  useEffect(() => {
    fetchUnreadSupport();
  }, [handleBack]);

  const fetchUnreadSupport = async () => {
    try {
      const response = await getSupportUnreadCount();
      setUnreadSupport(response.data?.count || 0);
    } catch (error) {
      console.error('Failed to fetch support unread:', error);
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('ru-RU', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  return (
    <div className="min-h-screen bg-gray-50" >
      {/* Header */}
      <div className="bg-gradient-to-br from-primary-500 to-primary-600 p-6 pb-16" style={{ paddingTop: "95px" }}>
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center">
            <User className="w-8 h-8 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">
              {user?.firstName} {user?.lastName}
            </h1>
            {user?.username && (
              <p className="text-primary-100">@{user.username}</p>
            )}
          </div>
        </div>
      </div>

      {/* Subscription card */}
      <div className="px-4 -mt-10">
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Crown className={`w-5 h-5 ${user?.hasActiveSubscription ? 'text-yellow-500' : 'text-gray-400'}`} />
              <h2 className="font-semibold text-dark">Подписка</h2>
            </div>
            <span className={`px-3 py-1 rounded-full text-sm font-medium ${
              user?.hasActiveSubscription
                ? 'bg-green-100 text-green-700'
                : 'bg-gray-100 text-gray-600'
            }`}>
              {user?.hasActiveSubscription ? 'Активна' : 'Не активна'}
            </span>
          </div>

          {user?.hasActiveSubscription && user?.subscription ? (
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">Начало</span>
                <span className="text-dark">{formatDate(user.subscription.startsAt)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Действует до</span>
                <span className="text-dark font-medium">{formatDate(user.subscription.expiresAt)}</span>
              </div>
            </div>
          ) : (
            <div>
              <p className="text-gray-500 text-sm mb-4">
                Оформите подписку для доступа ко всему контенту
              </p>
              <button
                onClick={() => navigate('/payment')}
                className="w-full btn btn-primary"
              >
                Оформить подписку
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Info */}
      <div className="p-4">
        <div className="card">
          <div className="p-4 border-b border-gray-100">
            <div className="flex items-center gap-3">
              <Calendar className="w-5 h-5 text-gray-400" />
              <div>
                <p className="text-sm text-gray-500">Telegram ID</p>
                <p className="text-dark font-mono">{user?.telegramId}</p>
              </div>
            </div>
          </div>


          <button
            onClick={() => navigate('/support')}
            className="w-full p-4 flex items-center gap-3 text-left border-b border-gray-100 hover:bg-gray-50 transition-colors"
          >
            <div className="relative">
              <MessageCircle className={`w-5 h-5 ${unreadSupport > 0 ? 'text-[#FF6B6B]' : 'text-primary-500'}`} />
              {unreadSupport > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-[#FF6B6B] rounded-full flex items-center justify-center text-white text-[9px] font-bold">
                  {unreadSupport > 9 ? '9+' : unreadSupport}
                </span>
              )}
            </div>
            <div className="flex-1">
              <span className="text-dark">Поддержка</span>
              <p className="text-xs text-gray-500">Связаться с нами</p>
            </div>
            {unreadSupport > 0 && (
              <span className="px-2 py-0.5 bg-[#FF6B6B] text-white text-xs rounded-full">
                {unreadSupport} {unreadSupport === 1 ? 'ответ' : 'ответа'}
              </span>
            )}
          </button>
          {(user?.isAdmin || user?.isModerator) && (
            <button
              onClick={() => navigate('/admin')}
              className="w-full p-4 flex items-center gap-3 text-left hover:bg-gray-50 transition-colors"
            >
              <Settings className="w-5 h-5 text-primary-500" />
              <span className="text-dark">Админ-панель</span>
            </button>
          )}
        </div>
      </div>

      {/* Close button */}
      <div className="p-4">
        <button
          onClick={close}
          className="w-full btn btn-outline text-gray-500 border-gray-300"
        >
          <LogOut className="w-5 h-5" />
          Закрыть приложение
        </button>
      </div>
    </div>
  );
};

export default ProfilePage;
