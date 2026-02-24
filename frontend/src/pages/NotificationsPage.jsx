import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Check, CheckCheck, Info, Gift, Sparkles, Clock, ChevronRight } from 'lucide-react';
import { getNotifications, markAsRead, markAllAsRead } from '../api';
import { useTelegram } from '../hooks/useTelegram';

const NotificationsPage = ({ user }) => {
  const navigate = useNavigate();
  const { hapticFeedback } = useTelegram();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  const handleBack = useCallback(() => {
    navigate('/');
  }, [navigate]);

  useEffect(() => {
    fetchNotifications();
  }, [handleBack]);

  const fetchNotifications = async () => {
    try {
      const response = await getNotifications();
      setNotifications(response.data);
    } catch (error) {
      console.error('Failed to fetch notifications:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleNotificationClick = async (notification) => {
    hapticFeedback('light');

    // Mark as read if not already
    if (!notification.is_read) {
      try {
        await markAsRead(notification.id);
        setNotifications(prev =>
          prev.map(n => n.id === notification.id ? { ...n, is_read: true } : n)
        );
      } catch (error) {
        console.error('Failed to mark as read:', error);
      }
    }

    // Navigate to link if present
    if (notification.link) {
      const separator = notification.link.includes('?') ? '&' : '?'; navigate(notification.link + separator + 'from=notifications');
    }
  };

  const handleMarkAllAsRead = async () => {
    hapticFeedback('medium');
    try {
      await markAllAsRead();
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    } catch (error) {
      console.error('Failed to mark all as read:', error);
    }
  };

  const getTypeIcon = (type) => {
    switch (type) {
      case 'promo':
        return <Gift className="w-5 h-5 text-amber-500" />;
      case 'update':
        return <Sparkles className="w-5 h-5 text-primary-500" />;
      case 'reminder':
        return <Clock className="w-5 h-5 text-orange-500" />;
      default:
        return <Info className="w-5 h-5 text-blue-500" />;
    }
  };

  const getTypeBg = (type) => {
    switch (type) {
      case 'promo':
        return 'bg-amber-50';
      case 'update':
        return 'bg-primary-50';
      case 'reminder':
        return 'bg-orange-50';
      default:
        return 'bg-blue-50';
    }
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Только что';
    if (diffMins < 60) return `${diffMins} мин назад`;
    if (diffHours < 24) return `${diffHours} ч назад`;
    if (diffDays < 7) return `${diffDays} дн назад`;
    return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
  };

  const unreadCount = notifications.filter(n => !n.is_read).length;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-100 p-4" style={{ paddingTop: "95px" }}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-primary-50 rounded-full flex items-center justify-center">
              <Bell className="w-5 h-5 text-primary-500" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-dark">Уведомления</h1>
              <p className="text-sm text-gray-500">
                {unreadCount > 0 ? `${unreadCount} непрочитанных` : 'Все прочитано'}
              </p>
            </div>
          </div>
          {unreadCount > 0 && (
            <button
              onClick={handleMarkAllAsRead}
              className="flex items-center gap-1 text-primary-500 text-sm font-medium"
            >
              <CheckCheck className="w-4 h-4" />
              Прочитать все
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="p-4">
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="card p-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 skeleton rounded-full" />
                  <div className="flex-1">
                    <div className="h-5 skeleton w-3/4 mb-2" />
                    <div className="h-4 skeleton w-full" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : notifications.length > 0 ? (
          <div className="space-y-3 ">
            {notifications.map((notification) => (
              <button
                key={notification.id}
                onClick={() => handleNotificationClick(notification)}
                className={`card w-full p-4 text-left transition-all ${
                  !notification.is_read ? 'border-l-4 border-l-primary-500' : ''
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${getTypeBg(notification.type)}`}>
                    {notification.icon ? <span className="text-xl">{notification.icon}</span> : getTypeIcon(notification.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className={`font-semibold ${!notification.is_read ? 'text-dark' : 'text-gray-600'}`}>
                        {(notification.title || "").replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}]\s*/u, "")}
                      </h3>
                      {notification.link && (
                        <ChevronRight className="w-5 h-5 text-gray-400 flex-shrink-0" />
                      )}
                    </div>
                    <p className={`text-sm mt-1 ${!notification.is_read ? 'text-gray-600' : 'text-gray-400'}`}>
                      {notification.message}
                    </p>
                    <div className="flex items-center gap-2 mt-2">
                      <span className="text-xs text-gray-400">
                        {formatDate(notification.created_at)}
                      </span>
                      {notification.is_read && (
                        <Check className="w-3 h-3 text-gray-400" />
                      )}
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="text-center py-16">
            <Bell className="w-16 h-16 text-gray-200 mx-auto mb-4" />
            <p className="text-gray-500 font-medium">Нет уведомлений</p>
            <p className="text-sm text-gray-400 mt-1">
              Здесь будут появляться важные сообщения
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default NotificationsPage;
