import { useEffect, useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Calendar, Crown, Settings, LogOut, FileText, Shield } from 'lucide-react';
import { useTelegram } from '../hooks/useTelegram';

const ProfilePage = ({ user }) => {
  const navigate = useNavigate();
  const { setBackButton, hideBackButton, close } = useTelegram();

  const handleBack = useCallback(() => {
    navigate('/');
  }, [navigate]);

  useEffect(() => {
    setBackButton(handleBack, true);
    return () => hideBackButton();
  }, [handleBack, setBackButton, hideBackButton]);

  const formatDate = (dateString) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('ru-RU', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-gradient-to-br from-primary-500 to-primary-600 p-6 pb-16">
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

          {user?.isAdmin && (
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
