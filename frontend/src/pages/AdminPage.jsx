import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3, Users, Globe, MapPin, Layers, Plus, Edit2, Trash2,
  ChevronRight, ChevronDown, ChevronUp, Download, Search, UserCheck, UserX,
  TrendingUp, DollarSign, Calendar, Bell, Image, Link as LinkIcon,
  X, Save, ArrowUp, ArrowDown, Eye, Send, Upload, Video, MessageSquare
} from 'lucide-react';
import {
  DndContext, closestCenter, KeyboardSensor, MouseSensor, TouchSensor,
  useSensor, useSensors
} from '@dnd-kit/core';
import {
  arrayMove, SortableContext, sortableKeyboardCoordinates,
  useSortable, verticalListSortingStrategy, rectSortingStrategy
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  getAdminStats, getAdminUsers, getAdminContent, getUserHistory,
  createCountry, updateCountry, deleteCountry,
  createCity, updateCity, deleteCity,
  createPlace, updatePlace, deletePlace, getAdminPlace,
  createCategory, updateCategory, deleteCategory,
  grantSubscription, revokeSubscription, setUserAdmin, setUserModerator,
  uploadMedia, deleteMedia, reorderPlaceMedia, addLink, deleteLink, addMediaByUrl,
  uploadCountryCover, getCountryMedia, uploadCountryMedia, deleteCountryMedia,
  uploadCityCover, getCityMedia, uploadCityMedia, deleteCityMedia, uploadPlaceCover,
  sendNotification, getTiers, reorderCountries, getAdminNotifications, createNotification, updateNotification, deleteNotification, sendPushNotification, getPushHistory, reorderCities, reorderPlaces, reorderCategories,
  exportUsers, getNotificationSettings, updateNotificationSettings,
  getDistricts, createDistrict, deleteDistrict, deleteUser,
  previewImport, executeImport, downloadImportTemplate, getAdminTickets, getSupportTicket, sendSupportMessage, closeSupportTicket,
  getAdminSupportUnreadCount
} from '../api';
import { useTelegram } from '../hooks/useTelegram';

const AdminPage = ({ user }) => {
  const navigate = useNavigate();
  const { setBackButton, hideBackButton, showConfirm, showAlert, hapticFeedback } = useTelegram();
  const [activeTab, setActiveTab] = useState('stats');
  const [loading, setLoading] = useState(true);
  const [initialFilter, setInitialFilter] = useState(null);
  const [initialSection, setInitialSection] = useState(null);
  const [unreadSupport, setUnreadSupport] = useState(0);

  useEffect(() => {
    setBackButton(() => navigate('/'), true);
    fetchUnreadSupport();
    return () => hideBackButton();
  }, []);

  useEffect(() => {
    // Refresh unread count when switching away from support tab
    if (activeTab !== 'support') {
      fetchUnreadSupport();
    }
  }, [activeTab]);

  const fetchUnreadSupport = async () => {
    try {
      const response = await getAdminSupportUnreadCount();
      setUnreadSupport(response.data?.count || 0);
    } catch (error) {
      console.error('Failed to fetch support unread:', error);
    }
  };

  const tabs = [
    { id: 'stats', label: 'Статистика', icon: BarChart3 },
    { id: 'users', label: 'Пользователи', icon: Users },
    { id: 'content', label: 'Контент', icon: Globe },
    { id: 'notify', label: 'Уведомления', icon: Bell },
  ];

  const handleNavigateFromStats = (tab, filter) => {
    hapticFeedback('light');
    if (tab === 'users') {
      setInitialFilter(filter);
      setActiveTab('users');
    } else if (tab === 'content') {
      setInitialSection(filter);
      setActiveTab('content');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-20" style={{ paddingTop: "95px" }}>
      {/* Header */}
      <div className="bg-white border-b border-gray-100 p-4">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-dark">Админ-панель</h1>
          <button
            onClick={() => { hapticFeedback('light'); setActiveTab('support'); }}
            className={`relative p-2 rounded-full transition-colors ${unreadSupport > 0 ? 'bg-[#FF6B6B]' : 'bg-gray-100 hover:bg-gray-200'}`}
          >
            <MessageSquare className={`w-5 h-5 ${unreadSupport > 0 ? 'text-white' : 'text-gray-600'}`} />
            {unreadSupport > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] bg-white text-[#FF6B6B] text-[10px] font-bold rounded-full flex items-center justify-center px-1">
                {unreadSupport > 99 ? '99+' : unreadSupport}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white border-b border-gray-100">
        <div className="flex overflow-x-auto scrollbar-thin px-2" style={{ WebkitOverflowScrolling: 'touch' }}>
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => { hapticFeedback('light'); setActiveTab(tab.id); setInitialFilter(null); setInitialSection(null); if (tab.id === 'support') fetchUnreadSupport(); }}
              className={`flex-shrink-0 flex items-center gap-2 px-4 py-3 border-b-2 transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'border-primary-500 text-primary-500'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              <div className="relative">
                <tab.icon className="w-4 h-4" />
                {tab.id === 'support' && unreadSupport > 0 && activeTab !== 'support' && (
                  <span className="absolute -top-1 -right-1 w-2 h-2 bg-[#FF6B6B] rounded-full" />
                )}
              </div>
              <span className="text-sm font-medium">{tab.label}</span>
              {tab.id === 'support' && unreadSupport > 0 && activeTab !== 'support' && (
                <span className="ml-1 px-1.5 py-0.5 bg-[#FF6B6B] text-white text-[10px] font-bold rounded-full">
                  {unreadSupport}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="p-4">
        {activeTab === 'stats' && <StatsTab onNavigate={handleNavigateFromStats} />}
        {activeTab === 'users' && <UsersTab initialFilter={initialFilter} />}
        {activeTab === 'content' && <ContentTab initialSection={initialSection} />}
        {activeTab === 'notify' && <NotifyTab />}
        {activeTab === 'support' && <SupportTab />}
      </div>
    </div>
  );
};

// ==================== STATS TAB ====================
const StatsTab = ({ onNavigate }) => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null);
  const { hapticFeedback } = useTelegram();
  const [period, setPeriod] = useState("all");

  useEffect(() => {
    fetchStats();
  }, [period]);

  const fetchStats = async () => {
    setLoading(true);
    try {
      const response = await getAdminStats(period);
      setStats(response.data);
    } catch (error) {
      console.error('Failed to fetch stats:', error);
    } finally {
      setLoading(false);
    }
  };

  const openModal = (type) => {
    hapticFeedback('light');
    setModal(type);
  };

  const closeModal = () => {
    hapticFeedback('light');
    setModal(null);
  };

  if (loading) {
    return <div className="space-y-3">{[1,2,3,4].map(i => <div key={i} className="h-20 skeleton rounded-xl" />)}</div>;
  }

  if (!stats) return <p className="text-gray-500 text-center py-8">Не удалось загрузить статистику</p>;

  const periodOptions = [
    { value: "today", label: "Сегодня" },
    { value: "week", label: "Неделя" },
    { value: "month", label: "Месяц" },
    { value: "year", label: "Год" },
    { value: "all", label: "Всё время" },
  ];

  const colorClasses = {
    blue: { bg: 'bg-blue-100', text: 'text-blue-600' },
    green: { bg: 'bg-green-100', text: 'text-green-600' },
    purple: { bg: 'bg-purple-100', text: 'text-purple-600' },
    indigo: { bg: 'bg-indigo-100', text: 'text-indigo-600' },
    yellow: { bg: 'bg-yellow-100', text: 'text-yellow-600' },
    red: { bg: 'bg-red-100', text: 'text-red-600' },
    gray: { bg: 'bg-gray-100', text: 'text-gray-600' },
  };

  const StatCard = ({ icon: Icon, value, label, color, onClick, isAlert }) => {
    const colors = colorClasses[color] || colorClasses.gray;
    return (
      <button
        onClick={onClick}
        className={`card p-4 text-left w-full active:scale-95 transition-all ${isAlert ? 'ring-2 ring-red-200' : ''}`}
      >
        <div className="flex items-start justify-between">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 ${colors.bg}`}>
            <Icon className={`w-5 h-5 ${colors.text}`} />
          </div>
          {isAlert && <span className="text-xs bg-red-500 text-white px-2 py-0.5 rounded-full">!</span>}
        </div>
        <p className="text-2xl font-bold text-dark">{value}</p>
        <p className="text-xs text-gray-500">{label}</p>
      </button>
    );
  };

  const Modal = ({ title, icon: Icon, color, children, onClose }) => {
    const colors = colorClasses[color] || colorClasses.blue;
    return (
      <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-4" onClick={onClose}>
        <div className="bg-white rounded-2xl w-full max-w-md max-h-[80vh] overflow-hidden" onClick={e => e.stopPropagation()}>
          <div className="p-4 border-b border-gray-100 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${colors.bg}`}>
                <Icon className={`w-5 h-5 ${colors.text}`} />
              </div>
              <h3 className="font-semibold text-dark">{title}</h3>
            </div>
            <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg">
              <X className="w-5 h-5 text-gray-500" />
            </button>
          </div>
          <div className="p-4 overflow-y-auto max-h-[60vh]">
            {children}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Period Selector */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {periodOptions.map(opt => (
          <button
            key={opt.value}
            onClick={() => { hapticFeedback("light"); setPeriod(opt.value); }}
            className={`px-3 py-1.5 rounded-full text-sm whitespace-nowrap transition-all ${
              period === opt.value
                ? "bg-primary-500 text-white"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {stats.subscriptions?.expiringSoon > 0 && (
        <button
          onClick={() => openModal('expiring')}
          className="w-full bg-red-50 border border-red-200 rounded-xl p-3 flex items-center gap-3 text-left"
        >
          <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0">
            <Bell className="w-5 h-5 text-red-600" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-medium text-red-800">Подписки истекают</p>
            <p className="text-xs text-red-600">{stats.subscriptions.expiringSoon} подписок истекут в ближайшие 7 дней</p>
          </div>
          <ChevronRight className="w-5 h-5 text-red-600" />
        </button>
      )}

      <div className="grid grid-cols-2 gap-3">
        <StatCard
          icon={Users}
          value={period === "all" ? (stats.users?.total || 0) : (stats.users?.inPeriod || 0)}
          label={period === "all" ? "Всего пользователей" : "За период"}
          color="blue"
          onClick={() => openModal('users')}
        />
        <StatCard
          icon={UserCheck}
          value={stats.subscriptions?.active || 0}
          label="Активных подписок"
          color="green"
          onClick={() => openModal('subscriptions')}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <StatCard
          icon={TrendingUp}
          value={stats.users?.newToday || 0}
          label="Новых сегодня"
          color="purple"
          onClick={() => openModal('growth')}
        />
        <StatCard
          icon={Calendar}
          value={stats.users?.newWeek || 0}
          label="За неделю"
          color="indigo"
          onClick={() => openModal('growth')}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <StatCard
          icon={DollarSign}
          value={`${(period === "all" ? (stats.revenue?.total || 0) : (stats.revenue?.inPeriod || 0)).toLocaleString('ru-RU')}₽`}
          label={period === "all" ? "Выручка всего" : "Выручка за период"}
          color="yellow"
          onClick={() => openModal('revenue')}
        />
        <StatCard
          icon={Bell}
          value={stats.subscriptions?.expiringSoon || 0}
          label="Истекает скоро"
          color={stats.subscriptions?.expiringSoon > 0 ? 'red' : 'gray'}
          isAlert={stats.subscriptions?.expiringSoon > 0}
          onClick={() => openModal('expiring')}
        />
      </div>

      <div className="card p-4">
        <h3 className="font-semibold text-dark mb-3 flex items-center gap-2">
          <Globe className="w-4 h-4 text-primary-500" />
          Контент
        </h3>
        <div className="flex justify-around">
          <button onClick={() => openModal('content')} className="text-center active:scale-95 transition-transform p-2">
            <p className="text-2xl font-bold text-primary-500">{stats.content?.countries || 0}</p>
            <p className="text-xs text-gray-500">Стран</p>
          </button>
          <div className="w-px bg-gray-200" />
          <button onClick={() => openModal('content')} className="text-center active:scale-95 transition-transform p-2">
            <p className="text-2xl font-bold text-primary-500">{stats.content?.cities || 0}</p>
            <p className="text-xs text-gray-500">Городов</p>
          </button>
          <div className="w-px bg-gray-200" />
          <button onClick={() => openModal('content')} className="text-center active:scale-95 transition-transform p-2">
            <p className="text-2xl font-bold text-primary-500">{stats.content?.places || 0}</p>
            <p className="text-xs text-gray-500">Мест</p>
          </button>
        </div>
      </div>

      <div className="card p-4">
        <h3 className="font-semibold text-dark mb-3 flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-primary-500" />
          Сводка
        </h3>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between items-center">
            <span className="text-gray-600">Конверсия в подписку</span>
            <span className="font-semibold text-dark">
              {stats.users?.total ? Math.round((stats.subscriptions?.active / stats.users?.total) * 100) : 0}%
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-gray-600">Средний чек</span>
            <span className="font-semibold text-dark">
              {stats.subscriptions?.active && stats.revenue?.total
                ? Math.round(stats.revenue.total / stats.subscriptions.active).toLocaleString('ru-RU')
                : 0}₽
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-gray-600">Рост за месяц</span>
            <span className={`font-semibold ${stats.users?.newMonth > 0 ? 'text-green-600' : 'text-gray-500'}`}>
              +{stats.users?.newMonth || 0} чел.
            </span>
          </div>
        </div>
      </div>

      <div className="flex gap-3">
        <button
          onClick={() => {
            hapticFeedback('light');
            const token = sessionStorage.getItem('auth_token') || '';
            const url = `/api/admin/export/users?auth=${encodeURIComponent(token)}&period=${period}`;
            window.open(url, '_blank');
          }}
          className="flex-1 btn btn-outline text-sm py-3 flex items-center justify-center"
        >
          <Download className="w-4 h-4 mr-2" /> Экспорт пользователей
        </button>
      </div>

      {/* Modals */}
      {modal === 'users' && (
        <Modal title="Пользователи" icon={Users} color="blue" onClose={closeModal}>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-blue-50 rounded-xl p-4 text-center">
                <p className="text-3xl font-bold text-blue-600">{stats.users?.total || 0}</p>
                <p className="text-xs text-blue-600/70">Всего</p>
              </div>
              <div className="bg-green-50 rounded-xl p-4 text-center">
                <p className="text-3xl font-bold text-green-600">{stats.subscriptions?.active || 0}</p>
                <p className="text-xs text-green-600/70">С подпиской</p>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between items-center py-2 border-b border-gray-100">
                <span className="text-gray-600">Новых сегодня</span>
                <span className="font-semibold text-purple-600">+{stats.users?.newToday || 0}</span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-gray-100">
                <span className="text-gray-600">За неделю</span>
                <span className="font-semibold text-indigo-600">+{stats.users?.newWeek || 0}</span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-gray-100">
                <span className="text-gray-600">За месяц</span>
                <span className="font-semibold text-blue-600">+{stats.users?.newMonth || 0}</span>
              </div>
              <div className="flex justify-between items-center py-2">
                <span className="text-gray-600">Без подписки</span>
                <span className="font-semibold text-gray-500">{(stats.users?.total || 0) - (stats.subscriptions?.active || 0)}</span>
              </div>
            </div>
            <button
              onClick={() => { closeModal(); onNavigate('users', 'all'); }}
              className="w-full btn btn-primary text-sm"
            >
              Перейти к списку пользователей
            </button>
          </div>
        </Modal>
      )}

      {modal === 'subscriptions' && (
        <Modal title="Подписки" icon={UserCheck} color="green" onClose={closeModal}>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-green-50 rounded-xl p-4 text-center">
                <p className="text-3xl font-bold text-green-600">{stats.subscriptions?.active || 0}</p>
                <p className="text-xs text-green-600/70">Активных</p>
              </div>
              <div className={`rounded-xl p-4 text-center ${stats.subscriptions?.expiringSoon > 0 ? 'bg-red-50' : 'bg-gray-50'}`}>
                <p className={`text-3xl font-bold ${stats.subscriptions?.expiringSoon > 0 ? 'text-red-600' : 'text-gray-400'}`}>
                  {stats.subscriptions?.expiringSoon || 0}
                </p>
                <p className={`text-xs ${stats.subscriptions?.expiringSoon > 0 ? 'text-red-600/70' : 'text-gray-400'}`}>Истекает скоро</p>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between items-center py-2 border-b border-gray-100">
                <span className="text-gray-600">Конверсия</span>
                <span className="font-semibold text-green-600">
                  {stats.users?.total ? Math.round((stats.subscriptions?.active / stats.users?.total) * 100) : 0}%
                </span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-gray-100">
                <span className="text-gray-600">Без подписки</span>
                <span className="font-semibold text-gray-500">
                  {(stats.users?.total || 0) - (stats.subscriptions?.active || 0)}
                </span>
              </div>
              {stats.subscriptions?.expiringSoon > 0 && (
                <div className="flex justify-between items-center py-2 text-red-600">
                  <span>Истекает в течение 7 дней</span>
                  <span className="font-semibold">{stats.subscriptions.expiringSoon}</span>
                </div>
              )}
            </div>
            <button
              onClick={() => { closeModal(); onNavigate('users', 'active'); }}
              className="w-full btn btn-primary text-sm"
            >
              Показать подписчиков
            </button>
          </div>
        </Modal>
      )}

      {modal === 'growth' && (
        <Modal title="Рост аудитории" icon={TrendingUp} color="purple" onClose={closeModal}>
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-purple-50 rounded-xl p-3 text-center">
                <p className="text-2xl font-bold text-purple-600">+{stats.users?.newToday || 0}</p>
                <p className="text-xs text-purple-600/70">Сегодня</p>
              </div>
              <div className="bg-indigo-50 rounded-xl p-3 text-center">
                <p className="text-2xl font-bold text-indigo-600">+{stats.users?.newWeek || 0}</p>
                <p className="text-xs text-indigo-600/70">Неделя</p>
              </div>
              <div className="bg-blue-50 rounded-xl p-3 text-center">
                <p className="text-2xl font-bold text-blue-600">+{stats.users?.newMonth || 0}</p>
                <p className="text-xs text-blue-600/70">Месяц</p>
              </div>
            </div>
            <div className="bg-gray-50 rounded-xl p-4">
              <div className="flex justify-between items-center mb-2">
                <span className="text-sm text-gray-600">Среднее в день (за месяц)</span>
                <span className="font-semibold text-dark">
                  {stats.users?.newMonth ? (stats.users.newMonth / 30).toFixed(1) : 0}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-600">Среднее в неделю</span>
                <span className="font-semibold text-dark">
                  {stats.users?.newMonth ? Math.round(stats.users.newMonth / 4) : 0}
                </span>
              </div>
            </div>
            <button
              onClick={() => { closeModal(); onNavigate('users', 'all'); }}
              className="w-full btn btn-primary text-sm"
            >
              Смотреть всех пользователей
            </button>
          </div>
        </Modal>
      )}

      {modal === 'revenue' && (
        <Modal title="Выручка" icon={DollarSign} color="yellow" onClose={closeModal}>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-yellow-50 rounded-xl p-4 text-center">
                <p className="text-2xl font-bold text-yellow-600">{(stats.revenue?.thisMonth || 0).toLocaleString('ru-RU')}₽</p>
                <p className="text-xs text-yellow-600/70">За месяц</p>
              </div>
              <div className="bg-green-50 rounded-xl p-4 text-center">
                <p className="text-2xl font-bold text-green-600">{(stats.revenue?.total || 0).toLocaleString('ru-RU')}₽</p>
                <p className="text-xs text-green-600/70">Всего</p>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between items-center py-2 border-b border-gray-100">
                <span className="text-gray-600">Средний чек</span>
                <span className="font-semibold text-dark">
                  {stats.subscriptions?.active && stats.revenue?.total
                    ? Math.round(stats.revenue.total / stats.subscriptions.active).toLocaleString('ru-RU')
                    : 0}₽
                </span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-gray-100">
                <span className="text-gray-600">Активных подписок</span>
                <span className="font-semibold text-green-600">{stats.subscriptions?.active || 0}</span>
              </div>
              <div className="flex justify-between items-center py-2">
                <span className="text-gray-600">Потенциал (без подписки)</span>
                <span className="font-semibold text-gray-500">
                  {((stats.users?.total || 0) - (stats.subscriptions?.active || 0))} чел.
                </span>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {modal === 'expiring' && (
        <Modal title="Истекающие подписки" icon={Bell} color="red" onClose={closeModal}>
          <div className="space-y-4">
            {stats.subscriptions?.expiringSoon > 0 ? (
              <>
                <div className="bg-red-50 rounded-xl p-4 text-center">
                  <p className="text-3xl font-bold text-red-600">{stats.subscriptions.expiringSoon}</p>
                  <p className="text-sm text-red-600/70">подписок истекают в ближайшие 7 дней</p>
                </div>
                <p className="text-sm text-gray-600">
                  Рекомендуем отправить напоминание о продлении подписки этим пользователям.
                </p>
                <button
                  onClick={() => { closeModal(); onNavigate('users', 'active'); }}
                  className="w-full btn btn-primary text-sm"
                >
                  Показать пользователей
                </button>
              </>
            ) : (
              <div className="text-center py-8">
                <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <UserCheck className="w-8 h-8 text-green-600" />
                </div>
                <p className="font-medium text-dark">Всё отлично!</p>
                <p className="text-sm text-gray-500 mt-1">Нет подписок, истекающих в ближайшие 7 дней</p>
              </div>
            )}
          </div>
        </Modal>
      )}

      {modal === 'content' && (
        <Modal title="Контент" icon={Globe} color="blue" onClose={closeModal}>
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-blue-50 rounded-xl p-3 text-center">
                <p className="text-2xl font-bold text-blue-600">{stats.content?.countries || 0}</p>
                <p className="text-xs text-blue-600/70">Стран</p>
              </div>
              <div className="bg-indigo-50 rounded-xl p-3 text-center">
                <p className="text-2xl font-bold text-indigo-600">{stats.content?.cities || 0}</p>
                <p className="text-xs text-indigo-600/70">Городов</p>
              </div>
              <div className="bg-purple-50 rounded-xl p-3 text-center">
                <p className="text-2xl font-bold text-purple-600">{stats.content?.places || 0}</p>
                <p className="text-xs text-purple-600/70">Мест</p>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between items-center py-2 border-b border-gray-100">
                <span className="text-gray-600">Городов на страну</span>
                <span className="font-semibold text-dark">
                  {stats.content?.countries ? (stats.content.cities / stats.content.countries).toFixed(1) : 0}
                </span>
              </div>
              <div className="flex justify-between items-center py-2">
                <span className="text-gray-600">Мест на город</span>
                <span className="font-semibold text-dark">
                  {stats.content?.cities ? (stats.content.places / stats.content.cities).toFixed(1) : 0}
                </span>
              </div>
            </div>
            <button
              onClick={() => { closeModal(); onNavigate('content', 'countries'); }}
              className="w-full btn btn-primary text-sm"
            >
              Управление контентом
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
};

// ==================== USERS TAB ====================
const UsersTab = ({ initialFilter }) => {
  const [users, setUsers] = useState([]);
  const [tiers, setTiers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTier, setFilterTier] = useState(initialFilter || 'all');
  const [selectedUser, setSelectedUser] = useState(null);
  const [userHistory, setUserHistory] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalUsers, setTotalUsers] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const PAGE_SIZE = 50;
  const { showConfirm, showAlert, hapticFeedback } = useTelegram();

  useEffect(() => {
    fetchTiers();
    fetchUsers('', initialFilter || 'all', 1, false);
  }, [initialFilter]);


  // Auto-search with debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchQuery !== undefined) {
        fetchUsers(searchQuery, filterTier, 1, false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);
  const fetchTiers = async () => {
    try {
      const response = await getTiers();
      setTiers(response.data || []);
    } catch (error) {
      console.error('Failed to fetch tiers:', error);
      setTiers([
        { id: 1, name: '3 месяца (скидка)', code: 'tier_discount', price: 2990, months: 3, has_vip_access: true },
        { id: 2, name: '3 месяца', code: 'tier_regular', price: 3990, months: 3, has_vip_access: true },
      ]);
    }
  };

  const fetchUsers = async (search = '', tierFilter = 'all', page = 1, append = false) => {
    if (append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }
    try {
      const params = { search, page, limit: PAGE_SIZE };
      if (tierFilter && tierFilter !== 'all') {
        params.tier = tierFilter;
      }
      const response = await getAdminUsers(params);
      const newUsers = response.data.users || [];
      const pagination = response.data.pagination || {};
      if (append) {
        setUsers(prev => [...prev, ...newUsers]);
      } else {
        setUsers(newUsers);
      }
      setCurrentPage(pagination.page || page);
      setTotalUsers(pagination.total || 0);
      setTotalPages(pagination.totalPages || 1);
    } catch (error) {
      console.error('Failed to fetch users:', error);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  const handleLoadMore = () => {
    const nextPage = currentPage + 1;
    fetchUsers(searchQuery, filterTier, nextPage, true);
  };

  const handleSearch = () => {
    fetchUsers(searchQuery, filterTier, 1, false);
  };

  const handleFilterChange = (newFilter) => {
    setFilterTier(newFilter);
    fetchUsers(searchQuery, newFilter, 1, false);
  };

  const handleViewUser = async (userId) => {
    hapticFeedback('light');
    if (selectedUser === userId) {
      setSelectedUser(null);
      setUserHistory(null);
      return;
    }
    setSelectedUser(userId);
    try {
      const response = await getUserHistory(userId);
      setUserHistory(response.data);
    } catch (error) {
      console.error('Failed to fetch user history:', error);
    }
  };

  // Reload all currently loaded pages after an action
  const reloadUsers = () => {
    fetchUsers(searchQuery, filterTier, 1, false);
  };

  const handleGrantSub = async (userId, tier) => {
    hapticFeedback('medium');
    try {
      await grantSubscription(userId, tier.id);
      showAlert(`Подписка "${tier.name}" добавлена!`);
      reloadUsers();
    } catch (error) {
      showAlert('Ошибка при добавлении подписки');
    }
  };

  const handleRevokeSub = async (userId) => {
    showConfirm('Отозвать подписку?', async (confirmed) => {
      if (confirmed) {
        try {
          await revokeSubscription(userId);
          showAlert('Подписка отозвана');
          reloadUsers();
        } catch (error) {
          showAlert('Ошибка');
        }
      }
    });
  };

  const handleDeleteUser = async (userId, isAdmin) => {
    if (isAdmin) return;
    showConfirm('Удалить пользователя? Все данные будут потеряны.', async (confirmed) => {
      if (!confirmed) return;
      try {
        await deleteUser(userId);
        reloadUsers();
      } catch (error) {
        showAlert(error.response?.data?.error || 'Ошибка удаления');
      }
    });
  };

  const handleToggleAdmin = async (userId, currentIsAdmin) => {
    showConfirm(currentIsAdmin ? 'Убрать права админа?' : 'Сделать администратором?', async (confirmed) => {
      if (confirmed) {
        try {
          await setUserAdmin(userId, !currentIsAdmin);
          showAlert(currentIsAdmin ? 'Права админа убраны' : 'Пользователь стал админом');
          reloadUsers();
        } catch (error) {
          showAlert('Ошибка');
        }
      }
    });
  };

  const handleToggleModerator = async (userId, currentIsModerator) => {
    showConfirm(currentIsModerator ? 'Убрать права модератора?' : 'Сделать модератором?', async (confirmed) => {
      if (confirmed) {
        try {
          await setUserModerator(userId, !currentIsModerator);
          showAlert(currentIsModerator ? 'Права модератора убраны' : 'Пользователь стал модератором');
          reloadUsers();
        } catch (error) {
          showAlert('Ошибка');
        }
      }
    });
  };

  const getSubscriptionBadge = (user) => {
    if (!user.subscription_expires || new Date(user.subscription_expires) <= new Date() || user.subscription_status !== 'active') {
      return <span className="px-2 py-1 bg-gray-100 text-gray-500 text-xs rounded-full">Нет</span>;
    }
    const amount = parseFloat(user.subscription_amount) || 0;
    // Выдано админом (amount = 0)
    if (amount === 0) {
      return <span className="px-2 py-1 bg-purple-100 text-purple-700 text-xs rounded-full flex items-center gap-1">🎁 Выдано</span>;
    }
    // Со скидкой (2990₽)
    if (amount <= 2990) {
      return <span className="px-2 py-1 bg-green-100 text-green-700 text-xs rounded-full flex items-center gap-1">🏷️ Скидка</span>;
    }
    // Полная цена (3990₽)
    return <span className="px-2 py-1 bg-amber-100 text-amber-700 text-xs rounded-full flex items-center gap-1">💼 Полная</span>;
  };

  return (
    <div className="space-y-4">
      {/* Search */}
      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
          placeholder="Поиск по имени или ID..."
          className="w-full pl-12 pr-4 py-3 border border-gray-200 rounded-xl"
        />
      </div>

      {/* Tier Filter */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        <button
          onClick={() => handleFilterChange('all')}
          className={`px-3 py-1.5 text-xs rounded-full whitespace-nowrap transition-colors ${
            filterTier === 'all' ? 'bg-primary-500 text-white' : 'bg-gray-100 text-gray-600'
          }`}
        >
          Все
        </button>
        <button
          onClick={() => handleFilterChange('active')}
          className={`px-3 py-1.5 text-xs rounded-full whitespace-nowrap transition-colors ${
            filterTier === 'active' ? 'bg-green-500 text-white' : 'bg-gray-100 text-gray-600'
          }`}
        >
          С подпиской
        </button>
        <button
          onClick={() => handleFilterChange('expired')}
          className={`px-3 py-1.5 text-xs rounded-full whitespace-nowrap transition-colors ${
            filterTier === 'expired' ? 'bg-gray-500 text-white' : 'bg-gray-100 text-gray-600'
          }`}
        >
          Без подписки
        </button>
        <button
          onClick={() => handleFilterChange('discount')}
          className={`px-3 py-1.5 text-xs rounded-full whitespace-nowrap transition-colors ${
            filterTier === 'discount' ? 'bg-green-500 text-white' : 'bg-gray-100 text-gray-600'
          }`}
        >
          🏷️ Скидка
        </button>
        <button
          onClick={() => handleFilterChange('full')}
          className={`px-3 py-1.5 text-xs rounded-full whitespace-nowrap transition-colors ${
            filterTier === 'full' ? 'bg-amber-500 text-white' : 'bg-gray-100 text-gray-600'
          }`}
        >
          💼 Полная
        </button>
        <button
          onClick={() => handleFilterChange('granted')}
          className={`px-3 py-1.5 text-xs rounded-full whitespace-nowrap transition-colors ${
            filterTier === 'granted' ? 'bg-purple-500 text-white' : 'bg-gray-100 text-gray-600'
          }`}
        >
          🎁 Выдано
        </button>
      </div>

      {loading ? (
        <div className="space-y-2">{[1,2,3].map(i => <div key={i} className="h-16 skeleton rounded-xl" />)}</div>
      ) : (
        <div className="space-y-2">
          {users.map((u) => (
            <div key={u.id} className="card p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center">
                    {u.is_admin ? '⚙️' : u.is_moderator ? '🛡️' : '👤'}
                  </div>
                  <div>
                    <p className="font-medium text-dark text-sm">{u.first_name} {u.last_name}</p>
                    <p className="text-xs text-gray-500">
                      {u.username ? `@${u.username}` : `ID: ${u.telegram_id}`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {getSubscriptionBadge(u)}
                  <button onClick={() => handleViewUser(u.id)} className="p-2">
                    <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${selectedUser === u.id ? 'rotate-180' : ''}`} />
                  </button>
                </div>
              </div>

              {selectedUser === u.id && (
                <div className="mt-3 pt-3 border-t border-gray-100 space-y-3">
                  <div className="text-xs text-gray-500 space-y-1">
                    <p>Telegram ID: <span className="font-mono">{u.telegram_id}</span></p>
                    <p>Регистрация: {new Date(u.created_at).toLocaleDateString('ru-RU')}</p>
                    {u.subscription_expires && new Date(u.subscription_expires) > new Date() && u.subscription_status === 'active' && (
                      <>
                        <p>Подписка до: <span className="font-medium text-green-600">{new Date(u.subscription_expires).toLocaleDateString('ru-RU')}</span></p>
                        {u.tier_name && (
                          <p>Тариф: <span className={`font-medium ${u.has_vip_access ? 'text-amber-600' : 'text-blue-600'}`}>
                            {u.has_vip_access && '💼 '}{u.tier_name}
                            {u.subscription_amount !== undefined && (
                              <span className="text-gray-500 font-normal">
                                {' '}— {u.subscription_amount > 0 ? (
                                  u.subscription_amount <= 2990 ? `${u.subscription_amount}₽ (скидка)` : `${u.subscription_amount}₽`
                                ) : '(выдана)'}
                              </span>
                            )}
                          </span></p>
                        )}
                      </>
                    )}
                  </div>

                  {userHistory && (
                    <div className="space-y-2">
                      {userHistory.favorites?.length > 0 && (
                        <div>
                          <p className="text-xs font-medium text-gray-600 mb-1">Избранное ({userHistory.favorites.length}):</p>
                          <div className="text-xs text-gray-500">
                            {userHistory.favorites.slice(0, 3).map(f => (
                              <span key={f.id} className="inline-block bg-gray-100 px-2 py-1 rounded mr-1 mb-1">{f.place_name}</span>
                            ))}
                            {userHistory.favorites.length > 3 && <span>+{userHistory.favorites.length - 3}</span>}
                          </div>
                        </div>
                      )}
                      {userHistory.payments?.length > 0 && (
                        <div>
                          <p className="text-xs font-medium text-gray-600 mb-1">Платежи ({userHistory.payments.length}):</p>
                          <div className="text-xs text-gray-500">
                            {userHistory.payments.slice(0, 2).map(p => (
                              <p key={p.id}>
                                {p.amount}₽ — {p.status}
                                {p.tier_name && <span className="text-blue-600"> ({p.tier_name})</span>}
                                {' '}({new Date(p.created_at).toLocaleDateString('ru-RU')})
                              </p>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Grant subscription button */}
                  {(!u.subscription_expires || new Date(u.subscription_expires) <= new Date() || u.subscription_status !== 'active') && tiers.length > 0 && (
                    <button
                      onClick={() => handleGrantSub(u.id, tiers[0])}
                      className="w-full text-xs px-3 py-2 bg-green-100 text-green-700 hover:bg-green-200 rounded-lg font-medium"
                    >
                      + Дать подписку (3 месяца)
                    </button>
                  )}

                  {/* Action buttons */}
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-100">
                    {u.subscription_expires && new Date(u.subscription_expires) > new Date() && u.subscription_status === 'active' && (
                      <button onClick={() => handleRevokeSub(u.id)} className="text-xs px-3 py-1.5 bg-red-100 text-red-700 rounded-lg">
                        − Отозвать подписку
                      </button>
                    )}
                    <button onClick={() => handleToggleModerator(u.id, u.is_moderator)} className="text-xs px-3 py-1.5 bg-blue-100 text-blue-700 rounded-lg">
                      {u.is_moderator ? '− Модератор' : '+ Модератор'}
                    </button>
                    <button onClick={() => handleToggleAdmin(u.id, u.is_admin)} className="text-xs px-3 py-1.5 bg-purple-100 text-purple-700 rounded-lg">
                      {u.is_admin ? '− Админ' : '+ Админ'}
                    </button>
                    {!u.is_admin && (
                      <button onClick={() => handleDeleteUser(u.id, u.is_admin)} className="text-xs px-3 py-1.5 bg-red-100 text-red-700 rounded-lg col-span-2">
                        Удалить
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}

          {users.length === 0 && !loading && <p className="text-gray-500 text-center py-8">Пользователи не найдены</p>}

          {/* Pagination info + Load more */}
          {users.length > 0 && (
            <div className="mt-4 space-y-2">
              <p className="text-xs text-gray-400 text-center">
                Показано {users.length} из {totalUsers}
              </p>
              {currentPage < totalPages && (
                <button
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                  className="w-full py-3 text-sm font-medium text-primary-600 bg-primary-50 hover:bg-primary-100 rounded-xl transition-colors disabled:opacity-50"
                >
                  {loadingMore ? (
                    <span className="flex items-center justify-center gap-2">
                      <div className="w-4 h-4 border-2 border-primary-300 border-t-primary-600 rounded-full animate-spin" />
                      Загрузка...
                    </span>
                  ) : (
                    `Показать ещё (стр. ${currentPage + 1} из ${totalPages})`
                  )}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ==================== SORTABLE MEDIA ITEM ====================
const SortableMediaItem = ({ media, onDelete }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: media.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
    zIndex: isDragging ? 1000 : 1,
  };
  return (
    <div ref={setNodeRef} style={style} className="relative w-20 h-20 touch-none" {...attributes} {...listeners}>
      {media.type === 'video' ? (
        <div className="w-full h-full bg-gray-100 rounded-lg flex items-center justify-center">
          {media.thumbnail ? (
            <img src={media.thumbnail} alt="" className="w-full h-full object-cover rounded-lg pointer-events-none" draggable={false} />
          ) : (
            <Video className="w-6 h-6 text-gray-400" />
          )}
        </div>
      ) : (
        <img src={media.thumbnail || media.url} alt="" className="w-full h-full object-cover rounded-lg pointer-events-none" draggable={false} />
      )}
      {isDragging && (
        <div className="absolute inset-0 border-2 border-primary-500 rounded-lg" />
      )}
      <button
        onClick={(e) => { e.stopPropagation(); onDelete(media.id); }}
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center z-20"
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  );
};

// ==================== SORTABLE ITEM ====================
const SortableItem = ({ id, children }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 1000 : 1,
  };
  return (
    <div ref={setNodeRef} style={style} {...attributes}>
      <div className="relative">
        {/* Drag handle - only this area triggers drag */}
        <div
          className="absolute left-0 top-0 bottom-0 w-10 flex items-center justify-center cursor-grab active:cursor-grabbing touch-none z-10"
          {...listeners}
        >
          <div className="w-1 h-8 bg-gray-300 rounded-full" />
        </div>
        {/* Content - allows normal touch/scroll */}
        <div className="pl-10">
          {children}
        </div>
      </div>
    </div>
  );
};

// ==================== CONTENT TAB ====================
const ContentTab = ({ initialSection }) => {
  const [content, setContent] = useState({ countries: [], cities: [], categories: [], places: [] });
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState(initialSection || 'countries');
  const [editModal, setEditModal] = useState(null);
  const [formData, setFormData] = useState({});
  const [selectedCountry, setSelectedCountry] = useState(null);
  const [selectedCity, setSelectedCity] = useState(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importPreview, setImportPreview] = useState(null);
  const [importing, setImporting] = useState(false);
  const [importResults, setImportResults] = useState(null);
  const importInputRef = useRef(null);
  const [deleting, setDeleting] = useState(null);
  const { showConfirm, showAlert, hapticFeedback } = useTelegram();

  // DnD sensors for mouse and touch
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 500, tolerance: 3 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    fetchContent();
  }, []);

  const fetchContent = async () => {
    try {
      const response = await getAdminContent();
      setContent(response.data);
    } catch (error) {
      console.error('Failed to fetch content:', error);
    } finally {
      setLoading(false);
    }
  };

  // Import functions
  const handleImportFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportFile(file);
    setImportResults(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const response = await previewImport(formData);
      setImportPreview(response.data);
    } catch (error) {
      showAlert('Ошибка: ' + (error.response?.data?.error || error.message));
      setImportFile(null);
      setImportPreview(null);
    }
  };

  const handleExecuteImport = async () => {
    if (!importFile) return;

    const confirmed = await showConfirm(`Импортировать ${importPreview?.totalRows} записей?`);
    if (!confirmed) return;

    setImporting(true);
    try {
      const formData = new FormData();
      formData.append('file', importFile);
      const response = await executeImport(formData);
      setImportResults(response.data.results);
      showAlert('Импорт завершён!');
      fetchContent();
    } catch (error) {
      showAlert('Ошибка: ' + (error.response?.data?.error || error.message));
    } finally {
      setImporting(false);
    }
  };

  const handleDownloadTemplate = () => {
    const url = window.location.origin + "/import_template.xlsx";
    
    // Try Telegram WebApp method first (works on mobile)
    if (window.Telegram?.WebApp?.openLink) {
      window.Telegram.WebApp.openLink(url);
      showAlert("Шаблон скачивается. Вернитесь в приложение после загрузки.");
      return;
    }
    
    // Fallback for desktop
    const link = document.createElement("a");
    link.href = "/import_template.xlsx";
    link.download = "import_template.xlsx";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showAlert("Шаблон скачан!");
  };

  const closeImportModal = () => {
    setShowImportModal(false);
    setImportFile(null);
    setImportPreview(null);
    setImportResults(null);
  };

  const openModal = (type, mode, item = null) => {
    hapticFeedback('light');
    setFormData(item || {});
    setEditModal({ type, mode, id: item?.id });
  };

  const handleSave = async () => {
    hapticFeedback('medium');
    try {
      const { type, mode, id } = editModal;

      if (type === 'country') {
        if (mode === 'create') await createCountry(formData);
        else await updateCountry(id, formData);
      } else if (type === 'city') {
        if (mode === 'create') await createCity({ ...formData, country_id: selectedCountry || formData.country_id });
        else await updateCity(id, formData);
      } else if (type === 'category') {
        if (mode === 'create') await createCategory(formData);
        else await updateCategory(id, formData);
      } else if (type === 'place') {
        if (mode === 'create') await createPlace({ ...formData, city_id: selectedCity || formData.city_id });
        else await updatePlace(id, formData);
      }

      setEditModal(null);
      fetchContent();
      showAlert('Сохранено!');
    } catch (error) {
      console.error('Save error:', error);
      showAlert('Ошибка сохранения');
    }
  };

  const handleDelete = async (type, id) => {
    if (deleting) return;
    showConfirm('Удалить?', async (confirmed) => {
      if (confirmed) {
        setDeleting(id);
        // Optimistic removal from state
        if (type === 'place') {
          setContent(prev => ({ ...prev, places: prev.places.filter(p => p.id !== id) }));
        } else if (type === 'country') {
          setContent(prev => ({ ...prev, countries: prev.countries.filter(c => c.id !== id) }));
        } else if (type === 'city') {
          setContent(prev => ({ ...prev, cities: prev.cities.filter(c => c.id !== id) }));
        } else if (type === 'category') {
          setContent(prev => ({ ...prev, categories: prev.categories.filter(c => c.id !== id) }));
        }
        try {
          if (type === 'country') await deleteCountry(id);
          else if (type === 'city') await deleteCity(id);
          else if (type === 'category') await deleteCategory(id);
          else if (type === 'place') await deletePlace(id);
          showAlert('Удалено');
        } catch (error) {
          // Revert on error
          fetchContent();
          showAlert('Ошибка удаления');
        } finally {
          setDeleting(null);
        }
      }
    });
  };

  const handleDragEnd = async (event, type) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    hapticFeedback('medium');

    let items, setItems, reorderFn;
    if (type === 'countries') {
      items = [...content.countries];
      reorderFn = reorderCountries;
    } else if (type === 'cities') {
      items = [...filteredCities];
      reorderFn = reorderCities;
    } else if (type === 'places') {
      items = [...filteredPlaces];
      reorderFn = reorderPlaces;
    } else if (type === 'categories') {
      items = [...content.categories];
      reorderFn = reorderCategories;
    }

    const oldIndex = items.findIndex(item => item.id === active.id);
    const newIndex = items.findIndex(item => item.id === over.id);
    const reordered = arrayMove(items, oldIndex, newIndex);

    // Update positions
    const itemsWithPositions = reordered.map((item, index) => ({
      id: item.id,
      position: index
    }));

    // Optimistic update
    if (type === 'countries') {
      setContent(prev => ({ ...prev, countries: reordered.map((item, i) => ({ ...item, position: i })) }));
    } else if (type === 'cities') {
      setContent(prev => ({
        ...prev,
        cities: prev.cities.map(c => {
          const updated = reordered.find(r => r.id === c.id);
          return updated ? { ...c, position: reordered.indexOf(updated) } : c;
        })
      }));
    } else if (type === 'places') {
      setContent(prev => ({
        ...prev,
        places: prev.places.map(p => {
          const updated = reordered.find(r => r.id === p.id);
          return updated ? { ...p, position: reordered.indexOf(updated) } : p;
        })
      }));
    } else if (type === 'categories') {
      setContent(prev => ({ ...prev, categories: reordered.map((item, i) => ({ ...item, position: i })) }));
    }

    try {
      await reorderFn(itemsWithPositions);
    } catch (error) {
      console.error('Reorder error:', error);
      showAlert('Ошибка сортировки');
      fetchContent(); // Revert on error
    }
  };


  const filteredCities = (selectedCountry
    ? content.cities.filter(c => c.country_id === selectedCountry)
    : content.cities).sort((a, b) => a.position - b.position);

  const filteredPlaces = (selectedCity
    ? content.places.filter(p => p.city_id === selectedCity)
    : content.places).sort((a, b) => a.position - b.position);

  if (loading) {
    return <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="h-16 skeleton rounded-xl" />)}</div>;
  }

  return (
    <div className="space-y-4">
      {/* Import button */}
      <div className="flex gap-2">
        <button
          onClick={() => setShowImportModal(true)}
          className="flex-1 card p-3 flex items-center justify-center gap-2 text-green-600 bg-green-50 border border-green-200"
        >
          <Upload className="w-5 h-5" /> Импорт из Excel
        </button>
      </div>

      {/* Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={closeImportModal}>
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="p-4 border-b flex items-center justify-between">
              <h3 className="text-lg font-semibold">Импорт из Excel</h3>
              <button onClick={closeImportModal} className="p-2"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-4 space-y-4">
              {/* Download template */}
              <button onClick={handleDownloadTemplate} className="w-full card p-3 flex items-center justify-center gap-2 text-primary-500 border border-primary-200">
                <Download className="w-5 h-5" /> Скачать шаблон Excel
              </button>

              {/* File input */}
              <input
                ref={importInputRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={handleImportFileChange}
                className="hidden"
              />
              <button
                onClick={() => importInputRef.current?.click()}
                className="w-full card p-4 flex items-center justify-center gap-2 text-gray-600 border-2 border-dashed border-gray-300"
              >
                <Upload className="w-5 h-5" />
                {importFile ? importFile.name : 'Выберите файл Excel'}
              </button>

              {/* Preview */}
              {importPreview && (
                <div className="space-y-3">
                  <div className="bg-blue-50 p-3 rounded-xl">
                    <p className="text-sm font-medium text-blue-800">Будет создано:</p>
                    <div className="grid grid-cols-2 gap-2 mt-2 text-sm text-blue-700">
                      <div>Стран: {importPreview.summary.countries}</div>
                      <div>Городов: {importPreview.summary.cities}</div>
                      <div>Районов: {importPreview.summary.districts}</div>
                      <div>Мест: {importPreview.summary.places}</div>
                    </div>
                  </div>

                  <div className="text-sm">
                    <p className="font-medium mb-2">Превью ({importPreview.preview.length} из {importPreview.totalRows}):</p>
                    <div className="space-y-1 max-h-40 overflow-y-auto">
                      {importPreview.preview.map((row, i) => (
                        <div key={i} className="bg-gray-50 p-2 rounded text-xs">
                          <span className="font-medium">{row.name}</span>
                          <span className="text-gray-500"> • {row.city} • {row.category}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    onClick={handleExecuteImport}
                    disabled={importing}
                    className="w-full bg-green-500 text-white py-3 rounded-xl font-medium disabled:opacity-50"
                  >
                    {importing ? 'Импорт...' : `Импортировать ${importPreview.totalRows} записей`}
                  </button>
                </div>
              )}

              {/* Results */}
              {importResults && (
                <div className="bg-green-50 p-3 rounded-xl">
                  <p className="text-sm font-medium text-green-800">Результат импорта:</p>
                  <div className="grid grid-cols-2 gap-2 mt-2 text-sm text-green-700">
                    <div>Стран: +{importResults.created.countries}</div>
                    <div>Городов: +{importResults.created.cities}</div>
                    <div>Районов: +{importResults.created.districts}</div>
                    <div>Мест: +{importResults.created.places}</div>
                    <div>Медиа: +{importResults.created.media}</div>
                    <div>Пропущено: {importResults.skipped}</div>
                  </div>
                  {importResults.errors.length > 0 && (
                    <div className="mt-2 text-xs text-red-600">
                      Ошибки: {importResults.errors.slice(0, 3).map(e => `Строка ${e.row}: ${e.error}`).join('; ')}
                      {importResults.errors.length > 3 && ` и ещё ${importResults.errors.length - 3}`}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Section tabs */}
      <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
        {[
          { id: 'countries', label: 'Страны', icon: Globe },
          { id: 'cities', label: 'Города', icon: MapPin },
          { id: 'places', label: 'Места', icon: Layers },
          { id: 'categories', label: 'Категории', icon: Layers },
        ].map((section) => (
          <button
            key={section.id}
            onClick={() => { setActiveSection(section.id); hapticFeedback('light'); }}
            className={`flex-shrink-0 flex items-center gap-2 px-4 py-2 rounded-full text-sm whitespace-nowrap ${
              activeSection === section.id ? 'bg-primary-500 text-white' : 'bg-gray-100 text-gray-700'
            }`}
          >
            <section.icon className="w-4 h-4" />
            <span>{section.label}</span>
          </button>
        ))}
      </div>

      {/* Countries */}
      {activeSection === 'countries' && (
        <div className="space-y-2">
          <button onClick={() => openModal('country', 'create')} className="w-full card p-3 flex items-center justify-center gap-2 text-primary-500 border-2 border-dashed border-primary-200">
            <Plus className="w-5 h-5" /> Добавить страну
          </button>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(e) => handleDragEnd(e, 'countries')}>
            <SortableContext items={content.countries.map(c => c.id)} strategy={verticalListSortingStrategy}>
              {content.countries.map((item, index) => (
                <SortableItem key={item.id} id={item.id}>
                  <div className="card p-3 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{item.flag || ''}</span>
                      <div>
                        <p className="font-medium text-dark">{item.name}</p>
                        <p className="text-xs text-gray-500">Позиция: {item.position}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button onClick={() => openModal('country', 'edit', item)} className="p-2 text-gray-400">
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDelete('country', item.id)} className="p-2 text-red-400">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </SortableItem>
              ))}
            </SortableContext>
          </DndContext>
        </div>
      )}

      {/* Cities */}
      {activeSection === 'cities' && (
        <div className="space-y-2">
          {selectedCountry && (
            <div className="flex items-center gap-2 mb-2">
              <button onClick={() => setSelectedCountry(null)} className="text-xs text-primary-500">← Все страны</button>
              <span className="text-xs text-gray-500">
                {content.countries.find(c => c.id === selectedCountry)?.flag} {content.countries.find(c => c.id === selectedCountry)?.name}
              </span>
            </div>
          )}
          <button onClick={() => openModal('city', 'create')} className="w-full card p-3 flex items-center justify-center gap-2 text-primary-500 border-2 border-dashed border-primary-200">
            <Plus className="w-5 h-5" /> Добавить город
          </button>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(e) => handleDragEnd(e, 'cities')}>
            <SortableContext items={filteredCities.map(c => c.id)} strategy={verticalListSortingStrategy}>
              {filteredCities.map((item, index) => (
                <SortableItem key={item.id} id={item.id}>
                  <div className="card p-3 flex items-center justify-between">
                    <div>
                      <p className="font-medium text-dark">{item.name}</p>
                      <p className="text-xs text-gray-500">{item.country_flag} {item.country_name} • Поз: {item.position}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button onClick={() => openModal('city', 'edit', item)} className="p-2 text-gray-400">
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDelete('city', item.id)} className="p-2 text-red-400">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </SortableItem>
              ))}
            </SortableContext>
          </DndContext>
        </div>
      )}

      {/* Places */}
      {activeSection === 'places' && (
        <div className="space-y-2">
          {/* City Filter */}
          <select
            value={selectedCity || ''}
            onChange={(e) => setSelectedCity(e.target.value ? parseInt(e.target.value) : null)}
            className="w-full p-3 border border-gray-200 rounded-xl bg-white text-dark"
          >
            <option value="">Все города</option>
            {content.cities.map(city => (
              <option key={city.id} value={city.id}>{city.name}</option>
            ))}
          </select>
          <button onClick={() => openModal('place', 'create')} className="w-full card p-3 flex items-center justify-center gap-2 text-primary-500 border-2 border-dashed border-primary-200">
            <Plus className="w-5 h-5" /> Добавить место
          </button>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(e) => handleDragEnd(e, 'places')}>
            <SortableContext items={filteredPlaces.map(p => p.id)} strategy={verticalListSortingStrategy}>
              {filteredPlaces.map((item, index) => (
                <SortableItem key={item.id} id={item.id}>
                  <div className="card p-3 flex items-center justify-between">
                    <div>
                      <p className="font-medium text-dark">{item.name}</p>
                      <p className="text-xs text-gray-500">{item.city_name} • {item.category_name} • Поз: {item.position}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button onClick={() => openModal('place', 'edit', item)} className="p-2 text-gray-400">
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDelete('place', item.id)} className="p-2 text-red-400">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </SortableItem>
              ))}
            </SortableContext>
          </DndContext>
        </div>
      )}

      {/* Categories */}
      {activeSection === 'categories' && (
        <div className="space-y-2">
          <button onClick={() => openModal('category', 'create')} className="w-full card p-3 flex items-center justify-center gap-2 text-primary-500 border-2 border-dashed border-primary-200">
            <Plus className="w-5 h-5" /> Добавить категорию
          </button>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(e) => handleDragEnd(e, 'categories')}>
            <SortableContext items={content.categories.map(c => c.id)} strategy={verticalListSortingStrategy}>
              {content.categories.map((item, index) => (
                <SortableItem key={item.id} id={item.id}>
                  <div className="card p-3 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="text-xl">{item.icon}</span>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-medium text-dark">{item.name}</p>
                          {item.is_vip && (
                            <span className="px-1.5 py-0.5 bg-yellow-100 text-yellow-700 text-xs rounded-full font-medium">Business</span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500">Позиция: {item.position}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="w-5 h-5 rounded-full" style={{ backgroundColor: item.color }} />
                      <button onClick={() => openModal('category', 'edit', item)} className="p-2 text-gray-400">
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDelete('category', item.id)} className="p-2 text-red-400">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </SortableItem>
              ))}
            </SortableContext>
          </DndContext>
        </div>
      )}

      {/* Edit Modal */}
      {editModal && (
        <EditModal
          editModal={editModal}
          formData={formData}
          setFormData={setFormData}
          content={content}
          onSave={handleSave}
          onClose={() => setEditModal(null)}
          selectedCountry={selectedCountry}
          selectedCity={selectedCity}
        />
      )}
    </div>
  );
};

// ==================== EDIT MODAL ====================
const EditModal = ({ editModal, formData, setFormData, content, onSave, onClose, selectedCountry, selectedCity }) => {
  const [placeMedia, setPlaceMedia] = useState([]);
  const [placeLinks, setPlaceLinks] = useState([]);
  const [cityDistricts, setCityDistricts] = useState([]);
  const [newDistrictName, setNewDistrictName] = useState('');
  const [entityMedia, setEntityMedia] = useState([]);
  const [newLink, setNewLink] = useState({ title: '', url: '' });
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);
  const coverInputRef = useRef(null);
  const entityMediaInputRef = useRef(null);
  const { showAlert } = useTelegram();
  // DnD sensors for media reorder
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 500, tolerance: 3 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  // Lock body scroll when modal is open
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  useEffect(() => {
    if (editModal.mode === 'edit' && editModal.id) {
      if (editModal.type === 'place') {
        fetchPlaceDetails();
      } else if (editModal.type === 'country' || editModal.type === 'city') {
        fetchEntityMedia();
      }
    } else {
      setPlaceMedia([]);
      setPlaceLinks([]);
      setEntityMedia([]);
    }
    // Load districts when editing/creating a place
    const cityId = selectedCity || formData.city_id;
    if (editModal.type === 'place' && cityId) {
      fetchCityDistricts(cityId);
    } else {
      setCityDistricts([]);
    }
  }, [editModal, selectedCity, formData.city_id]);

  const fetchCityDistricts = async (cityId) => {
    const id = cityId || selectedCity || formData.city_id;
    if (!id) return;
    try {
      const response = await getDistricts(id);
      setCityDistricts(response.data || []);
    } catch (error) {
      console.error('Failed to fetch districts:', error);
      setCityDistricts([]);
    }
  };

  const handleCreateDistrict = async () => {
    const cityId = selectedCity || formData.city_id;
    if (!newDistrictName.trim() || !cityId) return;
    try {
      const response = await createDistrict(cityId, { name: newDistrictName.trim() });
      setCityDistricts([...cityDistricts, response.data]);
      setFormData({ ...formData, district_id: response.data.id });
      setNewDistrictName('');
      showAlert('Район создан');
    } catch (error) {
      showAlert(error.response?.data?.error || 'Ошибка создания района');
    }
  };

  const handleDeleteDistrict = async (districtId) => {
    if (!districtId) return;
    try {
      await deleteDistrict(districtId);
      setFormData({ ...formData, district_id: null });
      const cityId = selectedCity || formData.city_id;
      if (cityId) {
        const res = await getDistricts(cityId);
        setCityDistricts(res.data || []);
      }
      showAlert('Район удалён');
    } catch (error) {
      showAlert(error.response?.data?.error || 'Ошибка удаления района');
    }
  };

  const fetchPlaceDetails = async () => {
    try {
      const response = await getAdminPlace(editModal.id);
      setPlaceMedia(response.data.media || []);
      setPlaceLinks(response.data.links || []);
    } catch (error) {
      console.error('Failed to fetch place details:', error);
    }
  };

  const fetchEntityMedia = async () => {
    if (!editModal?.id) return;
    try {
      let response;
      if (editModal.type === 'country') {
        response = await getCountryMedia(editModal.id);
      } else if (editModal.type === 'city') {
        response = await getCityMedia(editModal.id);
      }
      setEntityMedia(response?.data || []);
    } catch (error) {
      console.error('Failed to fetch entity media:', error);
      setEntityMedia([]);
    }
  };

  const handleCoverUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!editModal?.id) {
      showAlert('Сначала сохраните, затем добавьте обложку');
      return;
    }
    
    // Show local preview immediately
    const localUrl = URL.createObjectURL(file);
    setFormData(prev => ({ ...prev, cover_image: localUrl }));
    setUploading(true);
    
    try {
      const fd = new FormData();
      fd.append('file', file);
      let result;
      if (editModal.type === 'country') result = await uploadCountryCover(editModal.id, fd);
      else if (editModal.type === 'city') result = await uploadCityCover(editModal.id, fd);
      else if (editModal.type === 'place') result = await uploadPlaceCover(editModal.id, fd);
      
      // Update with server URL
      if (result?.data?.cover_image) {
        URL.revokeObjectURL(localUrl);
        setFormData(prev => ({ ...prev, cover_image: result.data.cover_image }));
      }
      showAlert('Обложка загружена!');
    } catch (error) {
      console.error('Cover upload error:', error);
      showAlert('Ошибка загрузки');
    } finally {
      setUploading(false);
      // Clear the input so same file can be selected again
      e.target.value = '';
    }
  };

  const handleEntityMediaUpload = async (e) => {
    try {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      if (!editModal?.id) {
        showAlert('Сначала сохраните, затем добавьте медиа');
        return;
      }
      setUploading(true);
      for (const file of files) {
        try {
          const fd = new FormData();
          fd.append('file', file);
          if (editModal.type === 'country') await uploadCountryMedia(editModal.id, fd);
          else if (editModal.type === 'city') await uploadCityMedia(editModal.id, fd);
        } catch (error) {
          console.error('Media upload error:', error);
          showAlert('Ошибка загрузки: ' + (error.message || 'неизвестная ошибка'));
        }
      }
      setUploading(false);
      await fetchEntityMedia();
      showAlert('Медиа загружено!');
    } catch (error) {
      console.error('Upload handler error:', error);
      setUploading(false);
    }
  };

  const handleDeleteEntityMedia = async (mediaId) => {
    try {
      if (editModal?.type === 'country') await deleteCountryMedia(mediaId);
      else if (editModal?.type === 'city') await deleteCityMedia(mediaId);
      await fetchEntityMedia();
    } catch (error) {
      console.error('Delete error:', error);
      showAlert('Ошибка удаления');
    }
  };

  const handleFileSelect = async (e) => {
    try {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      if (!editModal?.id) {
        showAlert('Сначала сохраните место, затем добавьте медиа');
        return;
      }
      setUploading(true);
      for (const file of files) {
        try {
          const fd = new FormData();
          fd.append('file', file);
          await uploadMedia(editModal.id, fd);
        } catch (error) {
          console.error('Upload error:', error);
          showAlert('Ошибка загрузки файла');
        }
      }
      setUploading(false);
      await fetchPlaceDetails();
      showAlert('Медиа загружено!');
    } catch (error) {
      console.error('File select error:', error);
      setUploading(false);
    }
  };

  const handleAddYoutubeVideo = async () => {
    if (!youtubeUrl.trim()) return;
    if (!editModal.id) {
      showAlert('Сначала сохраните место');
      return;
    }
    const videoIdMatch = youtubeUrl.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    if (!videoIdMatch) {
      showAlert('Неверный URL YouTube');
      return;
    }
    const videoId = videoIdMatch[1];
    const thumbnail = `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`;
    try {
      await addMediaByUrl(editModal.id, { url: youtubeUrl, type: 'video', thumbnail });
      setYoutubeUrl('');
      fetchPlaceDetails();
      showAlert('Видео добавлено!');
    } catch (error) {
      showAlert('Ошибка добавления видео');
    }
  };

  const handleDeleteMedia = async (mediaId) => {
    try {
      await deleteMedia(mediaId);
      fetchPlaceDetails();
    } catch (error) {
      showAlert('Ошибка удаления');
    }
  };

  const handleAddLink = async () => {
    if (!newLink.title || !newLink.url) return;
    if (!editModal.id) {
      showAlert('Сначала сохраните место');
      return;
    }
    try {
      await addLink(editModal.id, newLink);
      setNewLink({ title: '', url: '' });
      fetchPlaceDetails();
    } catch (error) {
      showAlert('Ошибка добавления ссылки');
    }
  };

  const handleDeleteLink = async (linkId) => {
    try {
      await deleteLink(linkId);
      fetchPlaceDetails();
    } catch (error) {
      showAlert('Ошибка удаления ссылки');
    }
  };

  const titles = {
    country: { create: 'Новая страна', edit: 'Редактировать страну' },
    city: { create: 'Новый город', edit: 'Редактировать город' },
    category: { create: 'Новая категория', edit: 'Редактировать категорию' },
    place: { create: 'Новое место', edit: 'Редактировать место' },
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-end z-50">
      <div className="bg-white w-full rounded-t-3xl p-4 overflow-y-auto pb-20 max-h-[90vh]">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-dark">{titles[editModal.type][editModal.mode]}</h3>
          <button onClick={onClose} className="p-2"><X className="w-5 h-5 text-gray-400" /></button>
        </div>

        <div className="space-y-4">
          {/* Name */}
          <div>
            <label className="block text-sm text-gray-500 mb-1">Название</label>
            <input
              type="text"
              value={formData.name || ''}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-4 py-3 border border-gray-200 rounded-xl"
              placeholder="Название"
            />
          </div>

          {/* Country/City: Name EN */}
          {(editModal.type === 'country' || editModal.type === 'city') && (
            <div>
              <label className="block text-sm text-gray-500 mb-1">Название (EN)</label>
              <input
                type="text"
                value={formData.name_en || ''}
                onChange={(e) => setFormData({ ...formData, name_en: e.target.value })}
                className="w-full px-4 py-3 border border-gray-200 rounded-xl"
                placeholder="Name in English"
              />
            </div>
          )}

          {/* Country: Flag */}
          {editModal.type === 'country' && (
            <div>
              <label className="block text-sm text-gray-500 mb-1">Флаг (эмодзи)</label>
              <input
                type="text"
                value={formData.flag || ''}
                onChange={(e) => setFormData({ ...formData, flag: e.target.value })}
                className="w-full px-4 py-3 border border-gray-200 rounded-xl"
                placeholder="🇷🇺"
              />
            </div>
          )}

          {/* Hint in create mode */}
          {editModal.mode === 'create' && (editModal.type === 'country' || editModal.type === 'city') && (
            <div className="bg-blue-50 p-3 rounded-xl text-blue-600 text-sm">
              💡 Сохраните сначала, затем откройте для редактирования чтобы добавить обложку
            </div>
          )}
          {editModal.mode === 'create' && editModal.type === 'place' && (
            <div className="bg-blue-50 p-3 rounded-xl text-blue-600 text-sm">
              💡 Сохраните сначала, затем откройте для редактирования чтобы добавить медиа
            </div>
          )}

          {/* Cover Upload for Country/City only */}
          {editModal.mode === 'edit' && (editModal.type === 'country' || editModal.type === 'city') && (
            <div>
              <label className="block text-sm text-gray-500 mb-2">Обложка</label>
              {formData.cover_image && (
                <div className="mb-2 relative">
                  <img src={formData.cover_image} alt="cover" className="w-full h-32 object-cover rounded-xl" />
                  {uploading && (
                    <div className="absolute inset-0 bg-black/50 rounded-xl flex items-center justify-center">
                      <div className="w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    </div>
                  )}
                </div>
              )}
              <button
                onClick={() => coverInputRef.current?.click()}
                className="w-full p-3 border-2 border-dashed border-gray-300 rounded-xl flex items-center justify-center gap-2 text-gray-500"
                disabled={uploading}
              >
                <Upload className="w-5 h-5" />
                {uploading ? 'Загрузка...' : 'Загрузить обложку'}
              </button>
              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                onChange={handleCoverUpload}
                className="hidden"
              />
            </div>
          )}


          {/* City: Country select */}
          {editModal.type === 'city' && (
            <div>
              <label className="block text-sm text-gray-500 mb-1">Страна</label>
              <select
                value={formData.country_id || selectedCountry || ''}
                onChange={(e) => setFormData({ ...formData, country_id: parseInt(e.target.value) })}
                className="w-full px-4 py-3 border border-gray-200 rounded-xl"
              >
                <option value="">Выберите страну</option>
                {content.countries.map((c) => (
                  <option key={c.id} value={c.id}>{c.flag} {c.name}</option>
                ))}
              </select>
            </div>
          )}

          {/* Category fields */}
          {editModal.type === 'category' && (
            <>
              <div>
                <label className="block text-sm text-gray-500 mb-1">Иконка (эмодзи)</label>
                <input
                  type="text"
                  value={formData.icon || ''}
                  onChange={(e) => setFormData({ ...formData, icon: e.target.value })}
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl"
                  placeholder="🍽️"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-500 mb-1">Цвет</label>
                <input
                  type="color"
                  value={formData.color || '#3B82F6'}
                  onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                  className="w-full h-12 border border-gray-200 rounded-xl"
                />
              </div>
              <button
                type="button"
                onClick={() => setFormData({ ...formData, is_vip: !formData.is_vip })}
                className={`w-full p-4 rounded-xl flex items-center justify-between transition-all ${
                  formData.is_vip ? 'bg-amber-500 text-white' : 'bg-gray-100 text-gray-600'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl">💼</span>
                  <div className="text-left">
                    <span className="font-medium block">Business категория</span>
                    <span className="text-xs opacity-80">Видна только с Business тарифом</span>
                  </div>
                </div>
                <div className={`w-12 h-7 rounded-full p-1 transition-colors ${formData.is_vip ? 'bg-amber-600' : 'bg-gray-300'}`}>
                  <div className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${formData.is_vip ? 'translate-x-5' : 'translate-x-0'}`} />
                </div>
              </button>
            </>
          )}

          {/* Place fields */}
          {editModal.type === 'place' && (
            <>
              <div>
                <label className="block text-sm text-gray-500 mb-1">Город</label>
                <select
                  value={formData.city_id || selectedCity || ''}
                  onChange={(e) => setFormData({ ...formData, city_id: parseInt(e.target.value) })}
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl"
                >
                  <option value="">Выберите город</option>
                  {content.cities.map((c) => (
                    <option key={c.id} value={c.id}>{c.country_flag} {c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm text-gray-500 mb-1">Категория</label>
                <select
                  value={formData.category_id || ''}
                  onChange={(e) => setFormData({ ...formData, category_id: parseInt(e.target.value) })}
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl"
                >
                  <option value="">Выберите категорию</option>
                  {content.categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
                  ))}
                </select>
              </div>

              {/* Multi-language names */}
              <div className="bg-blue-50 p-3 rounded-xl space-y-3">
                <p className="text-xs text-blue-600 font-medium">Название на разных языках</p>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Название (EN)</label>
                  <input type="text" value={formData.name_en || ''} onChange={(e) => setFormData({ ...formData, name_en: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="Name in English" />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Название (местный язык)</label>
                  <input type="text" value={formData.name_local || ''} onChange={(e) => setFormData({ ...formData, name_local: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="金茂大厦" />
                </div>
              </div>

              {/* Addresses */}
              <div className="bg-green-50 p-3 rounded-xl space-y-3">
                <p className="text-xs text-green-600 font-medium">Адрес</p>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Адрес</label>
                  <input type="text" value={formData.address || ''} onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="Улица, дом" />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Адрес (EN)</label>
                  <input type="text" value={formData.address_en || ''} onChange={(e) => setFormData({ ...formData, address_en: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="Address" />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Адрес (местный язык)</label>
                  <input type="text" value={formData.address_local || ''} onChange={(e) => setFormData({ ...formData, address_local: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="上海市..." />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Координаты</label>
                  <input type="text" value={formData.coordinates || ''} onChange={(e) => setFormData({ ...formData, coordinates: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="55.7558,37.6173" />
                  <p className="text-xs text-gray-400 mt-1">Широта,долгота — из Google Maps</p>
                </div>
              </div>

              {/* Districts */}
              <div className="bg-purple-50 p-3 rounded-xl space-y-3">
                <p className="text-xs text-purple-600 font-medium">Район</p>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Выберите район</label>
                  <select
                    value={formData.district_id || ''}
                    onChange={(e) => setFormData({ ...formData, district_id: e.target.value ? parseInt(e.target.value) : null })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                  >
                    <option value="">Без района</option>
                    {cityDistricts.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                  {formData.district_id && (
                    <button
                      type="button"
                      onClick={() => handleDeleteDistrict(formData.district_id)}
                      className="mt-1 text-xs text-red-500 hover:text-red-700"
                    >
                      Удалить выбранный район
                    </button>
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newDistrictName}
                    onChange={(e) => setNewDistrictName(e.target.value)}
                    className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm"
                    placeholder="Новый район..."
                  />
                  <button
                    type="button"
                    onClick={handleCreateDistrict}
                    disabled={!newDistrictName.trim()}
                    className="px-3 py-2 bg-purple-500 text-white rounded-lg text-sm disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm text-gray-500 mb-1">Телефон</label>
                <input type="text" value={formData.phone || ''} onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl" placeholder="+7..." />
              </div>
              <div>
                <label className="block text-sm text-gray-500 mb-1">Сайт</label>
                <input type="text" value={formData.website || ''} onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl" placeholder="https://..." />
              </div>
              <div>
                <label className="block text-sm text-gray-500 mb-1">Ценовая категория</label>
                <select value={formData.price_range || ''} onChange={(e) => setFormData({ ...formData, price_range: e.target.value })}
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl">
                  <option value="">Выберите</option>
                  <option value="$">$ — Бюджетно</option>
                  <option value="$$">$$ — Средне</option>
                  <option value="$$$">$$$ — Дорого</option>
                  <option value="$$$$">$$$$ — Премиум</option>
                  <option value="Бесплатно">Бесплатно</option>
                </select>
              </div>
              <div>
                <label className="block text-sm text-gray-500 mb-1">Часы работы</label>
                <textarea value={formData.working_hours || ''} onChange={(e) => setFormData({ ...formData, working_hours: e.target.value })}
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl" rows={3} placeholder="Пн-Пт: 10:00-22:00" />
              </div>
              <div>
                <label className="block text-sm text-gray-500 mb-1">Советы</label>
                <textarea value={formData.tips || ''} onChange={(e) => setFormData({ ...formData, tips: e.target.value })}
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl" rows={2} placeholder="Полезные советы..." />
              </div>

              {/* Media section with drag-and-drop */}
              {editModal.mode === 'edit' && (
                <div>
                  <label className="block text-sm text-gray-500 mb-2">Фото и видео <span className="text-gray-400">(перетаскивайте для сортировки)</span></label>
                  <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={async (event) => {
                      const { active, over } = event;
                      if (!over || active.id === over.id) return;
                      const oldIndex = placeMedia.findIndex(m => m.id === active.id);
                      const newIndex = placeMedia.findIndex(m => m.id === over.id);
                      if (oldIndex === -1 || newIndex === -1) return;
                      const reordered = arrayMove(placeMedia, oldIndex, newIndex);
                      setPlaceMedia(reordered);
                      try {
                        const items = reordered.map((m, i) => ({ id: m.id, position: i }));
                        await reorderPlaceMedia(editModal.id, items);
                      } catch (e) {
                        console.error('Failed to reorder media:', e);
                      }
                    }}
                  >
                    <SortableContext items={placeMedia.map(m => m.id)} strategy={rectSortingStrategy}>
                      <div className="flex flex-wrap gap-2 mb-2">
                        {placeMedia.map((media) => (
                          <SortableMediaItem key={media.id} media={media} onDelete={handleDeleteMedia} />
                        ))}
                        <button onClick={() => fileInputRef.current?.click()}
                          className="w-20 h-20 border-2 border-dashed border-gray-300 rounded-lg flex items-center justify-center text-gray-400"
                          disabled={uploading}>
                          {uploading ? '...' : <Plus className="w-6 h-6" />}
                        </button>
                      </div>
                    </SortableContext>
                  </DndContext>
                  <input ref={fileInputRef} type="file" multiple accept="image/*,video/*" onChange={handleFileSelect} className="hidden" />

                  {/* YouTube URL input */}
                  <div className="flex gap-2 mt-3">
                    <input type="text" value={youtubeUrl} onChange={(e) => setYoutubeUrl(e.target.value)}
                      className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="YouTube URL" />
                    <button onClick={handleAddYoutubeVideo} className="px-4 py-2 bg-red-500 text-white rounded-lg text-sm">
                      <Video className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Links section */}
              {editModal.mode === 'edit' && (
                <div>
                  <label className="block text-sm text-gray-500 mb-2">Ссылки</label>
                  <div className="space-y-2 mb-2">
                    {placeLinks.map((link) => (
                      <div key={link.id} className="flex items-center gap-2 bg-gray-50 p-2 rounded-lg">
                        <LinkIcon className="w-4 h-4 text-gray-400" />
                        <span className="flex-1 text-sm truncate text-gray-700">{link.title}</span>
                        <button onClick={() => handleDeleteLink(link.id)} className="text-red-400">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input type="text" value={newLink.title} onChange={(e) => setNewLink({ ...newLink, title: e.target.value })}
                      className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="Название" />
                    <input type="text" value={newLink.url} onChange={(e) => setNewLink({ ...newLink, url: e.target.value })}
                      className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="URL" />
                    <button onClick={handleAddLink} className="px-3 py-2 bg-primary-500 text-white rounded-lg">
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Description */}
          {editModal.type !== 'category' && (
            <div>
              <label className="block text-sm text-gray-500 mb-1">Описание</label>
              <textarea value={formData.description || ''} onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="w-full px-4 py-3 border border-gray-200 rounded-xl" rows={3} placeholder="Описание..." />
            </div>
          )}

          {/* Position */}
          <div>
            <label className="block text-sm text-gray-500 mb-1">Позиция</label>
            <input type="number" value={formData.position || 0} onChange={(e) => setFormData({ ...formData, position: parseInt(e.target.value) || 0 })}
              className="w-full px-4 py-3 border border-gray-200 rounded-xl" placeholder="0" />
          </div>
        </div>

        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="flex-1 btn btn-outline">Отмена</button>
          <button onClick={onSave} className="flex-1 btn btn-primary">
            <Save className="w-4 h-4 mr-2" /> Сохранить
          </button>
        </div>
      </div>
    </div>
  );
};
const NotifyTab = () => {
  const [activeSection, setActiveSection] = useState("inapp");
  const [notifications, setNotifications] = useState([]);
  const [pushHistory, setPushHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [sending, setSending] = useState(false);
  const { showAlert, showConfirm, hapticFeedback } = useTelegram();

  // In-app notification form
  const [formData, setFormData] = useState({
    title: "",
    message: "",
    type: "info",
    target_audience: "all",
    link: "",
    icon: "",
    expires_at: ""
  });

  // Push notification form
  const [pushTitle, setPushTitle] = useState("");
  const [pushMessage, setPushMessage] = useState("");
  const [pushAudience, setPushAudience] = useState("all");

  // Auto-notification settings
  const [settings, setSettings] = useState({
    auto_inapp_country: false,
    auto_inapp_city: false,
    auto_inapp_place: false,
    auto_push_country: false,
    auto_push_city: false,
    auto_push_place: false,
    auto_notify_audience: "subscribed"
  });
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [notifRes, histRes, settingsRes] = await Promise.all([
        getAdminNotifications(),
        getPushHistory(),
        getNotificationSettings()
      ]);
      setNotifications(notifRes.data || []);
      setPushHistory(histRes.data || []);
      if (settingsRes.data) {
        setSettings(prev => ({ ...prev, ...settingsRes.data }));
      }
    } catch (error) {
      console.error("Failed to fetch notifications:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleSettingChange = async (key, value) => {
    hapticFeedback("light");
    const newSettings = { ...settings, [key]: value };
    setSettings(newSettings);

    // Auto-save settings
    setSettingsSaving(true);
    try {
      await updateNotificationSettings(newSettings);
    } catch (error) {
      console.error("Failed to save settings:", error);
      showAlert("Ошибка сохранения настроек");
      // Revert on error
      setSettings(prev => ({ ...prev, [key]: !value }));
    } finally {
      setSettingsSaving(false);
    }
  };

  const resetForm = () => {
    setFormData({
      title: "",
      message: "",
      type: "info",
      target_audience: "all",
      link: "",
      icon: "",
      expires_at: ""
    });
    setEditingId(null);
    setShowForm(false);
  };

  const handleEdit = (notification) => {
    hapticFeedback("light");
    setFormData({
      title: notification.title || "",
      message: notification.message || "",
      type: notification.type || "info",
      target_audience: notification.target_audience || "all",
      link: notification.link || "",
      icon: notification.icon || "",
      expires_at: notification.expires_at ? notification.expires_at.split("T")[0] : ""
    });
    setEditingId(notification.id);
    setShowForm(true);
  };

  const handleSaveNotification = async () => {
    if (!formData.title.trim() || !formData.message.trim()) {
      showAlert("Заполните заголовок и сообщение");
      return;
    }

    hapticFeedback("medium");
    try {
      if (editingId) {
        await updateNotification(editingId, formData);
        showAlert("Уведомление обновлено!");
      } else {
        await createNotification(formData);
        showAlert("Уведомление создано!");
      }
      resetForm();
      fetchData();
    } catch (error) {
      showAlert("Ошибка сохранения");
    }
  };

  const handleDeleteNotification = async (id) => {
    const confirmed = await showConfirm("Удалить уведомление?");
    if (!confirmed) return;

    hapticFeedback("medium");
    try {
      await deleteNotification(id);
      showAlert("Удалено!");
      fetchData();
    } catch (error) {
      showAlert("Ошибка удаления");
    }
  };

  const handleSendPush = async () => {
    if (!pushMessage.trim()) {
      showAlert("Введите сообщение");
      return;
    }

    hapticFeedback("medium");
    setSending(true);

    try {
      const response = await sendPushNotification({
        title: pushTitle,
        message: pushMessage,
        target_audience: pushAudience
      });
      showAlert(`Отправлено: ${response.data.sent_count}, ошибок: ${response.data.failed_count}`);
      setPushTitle("");
      setPushMessage("");
      fetchData();
    } catch (error) {
      showAlert("Ошибка отправки");
    } finally {
      setSending(false);
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return "-";
    return new Date(dateString).toLocaleString("ru-RU", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit"
    });
  };

  const typeLabels = {
    info: { label: "Инфо", color: "bg-blue-100 text-blue-700" },
    promo: { label: "Промо", color: "bg-amber-100 text-amber-700" },
    update: { label: "Обновление", color: "bg-purple-100 text-purple-700" },
    reminder: { label: "Напоминание", color: "bg-orange-100 text-orange-700" }
  };

  const audienceLabels = {
    all: "Все",
    subscribed: "С подпиской",
    unsubscribed: "Без подписки"
  };

  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="card p-4">
            <div className="h-5 skeleton w-32 mb-2" />
            <div className="h-4 skeleton w-full" />
          </div>
        ))}
      </div>
    );
  }

  // Toggle component
  const Toggle = ({ enabled, onChange, label, sublabel }) => (
    <div className="flex items-center justify-between py-2">
      <div>
        <p className="font-medium text-dark">{label}</p>
        {sublabel && <p className="text-sm text-gray-500">{sublabel}</p>}
      </div>
      <button
        onClick={() => onChange(!enabled)}
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
          enabled ? "bg-primary-500" : "bg-gray-200"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
            enabled ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Section Tabs */}
      <div className="flex gap-2">
        <button
          onClick={() => setActiveSection("inapp")}
          className={`flex-1 py-2 px-3 rounded-xl text-sm font-medium transition-colors ${
            activeSection === "inapp"
              ? "bg-primary-500 text-white"
              : "bg-white text-gray-600 border border-gray-200"
          }`}
        >
          In-app
        </button>
        <button
          onClick={() => setActiveSection("push")}
          className={`flex-1 py-2 px-3 rounded-xl text-sm font-medium transition-colors ${
            activeSection === "push"
              ? "bg-primary-500 text-white"
              : "bg-white text-gray-600 border border-gray-200"
          }`}
        >
          Push
        </button>
        <button
          onClick={() => setActiveSection("settings")}
          className={`flex-1 py-2 px-3 rounded-xl text-sm font-medium transition-colors ${
            activeSection === "settings"
              ? "bg-primary-500 text-white"
              : "bg-white text-gray-600 border border-gray-200"
          }`}
        >
          Авто
        </button>
      </div>

      {activeSection === "inapp" && (
        <>
          {/* Create Button */}
          <button
            onClick={() => { hapticFeedback("light"); setShowForm(true); }}
            className="card w-full p-4 flex items-center justify-center gap-2 text-primary-500 border-2 border-dashed border-primary-200"
          >
            <Plus className="w-5 h-5" />
            <span className="font-medium">Создать уведомление</span>
          </button>

          {/* Notification Form Modal */}
          {showForm && (
            <div className="card p-4 space-y-4 border-2 border-primary-200">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-dark">
                  {editingId ? "Редактирование" : "Новое уведомление"}
                </h3>
                <button onClick={resetForm}>
                  <X className="w-5 h-5 text-gray-400" />
                </button>
              </div>

              <div>
                <label className="block text-sm text-gray-500 mb-1">Заголовок *</label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-200 rounded-xl"
                  placeholder="Заголовок уведомления"
                />
              </div>

              <div>
                <label className="block text-sm text-gray-500 mb-1">Сообщение *</label>
                <textarea
                  value={formData.message}
                  onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-200 rounded-xl"
                  rows={3}
                  placeholder="Текст уведомления"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm text-gray-500 mb-1">Тип</label>
                  <select
                    value={formData.type}
                    onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-200 rounded-xl"
                  >
                    <option value="info">Инфо</option>
                    <option value="promo">Промо</option>
                    <option value="update">Обновление</option>
                    <option value="reminder">Напоминание</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm text-gray-500 mb-1">Аудитория</label>
                  <select
                    value={formData.target_audience}
                    onChange={(e) => setFormData({ ...formData, target_audience: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-200 rounded-xl"
                  >
                    <option value="all">Все</option>
                    <option value="subscribed">С подпиской</option>
                    <option value="unsubscribed">Без подписки</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm text-gray-500 mb-1">Иконка (эмодзи)</label>
                  <input
                    type="text"
                    value={formData.icon}
                    onChange={(e) => setFormData({ ...formData, icon: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-200 rounded-xl"
                    placeholder="🎉"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-500 mb-1">Истекает</label>
                  <input
                    type="date"
                    value={formData.expires_at}
                    onChange={(e) => setFormData({ ...formData, expires_at: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-200 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm text-gray-500 mb-1">Ссылка (при клике)</label>
                <input
                  type="text"
                  value={formData.link}
                  onChange={(e) => setFormData({ ...formData, link: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-200 rounded-xl"
                  placeholder="/country/1 или /place/5"
                />
              </div>

              <button
                onClick={handleSaveNotification}
                className="w-full btn btn-primary py-3"
              >
                <span className="flex items-center justify-center gap-2">
                  <Save className="w-4 h-4" />
                  {editingId ? "Сохранить" : "Создать"}
                </span>
              </button>
            </div>
          )}

          {/* Notifications List */}
          <div className="space-y-3">
            {notifications.length === 0 ? (
              <div className="card p-8 text-center">
                <Bell className="w-12 h-12 text-gray-200 mx-auto mb-3" />
                <p className="text-gray-500">Нет уведомлений</p>
              </div>
            ) : (
              notifications.map((notif) => (
                <div key={notif.id} className={`card p-4 ${!notif.is_active ? "opacity-50" : ""}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        {notif.icon && <span className="text-lg">{notif.icon}</span>}
                        
                        <h4 className="font-semibold text-dark truncate">{(notif.title || "").replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}]\s*/u, "")}</h4>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${typeLabels[notif.type]?.color || "bg-gray-100"}`}>
                          {typeLabels[notif.type]?.label || notif.type}
                        </span>
                      </div>
                      <p className="text-sm text-gray-600 line-clamp-2">{notif.message}</p>
                      <div className="flex items-center gap-3 mt-2 text-xs text-gray-400">
                        <span>{audienceLabels[notif.target_audience] || notif.target_audience}</span>
                        <span>•</span>
                        <span>Прочитано: {notif.read_count || 0}</span>
                        <span>•</span>
                        <span>{formatDate(notif.created_at)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleEdit(notif)}
                        className="p-2 text-gray-400 hover:text-primary-500"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteNotification(notif.id)}
                        className="p-2 text-gray-400 hover:text-red-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}

      {activeSection === "push" && (
        <>
          {/* Send Push Form */}
          <div className="card p-4 space-y-4">
            <h3 className="font-semibold text-dark">Отправить Push через Telegram</h3>

            <div>
              <label className="block text-sm text-gray-500 mb-1">Заголовок (опционально)</label>
              <input
                type="text"
                value={pushTitle}
                onChange={(e) => setPushTitle(e.target.value)}
                className="w-full px-4 py-2 border border-gray-200 rounded-xl"
                placeholder="Заголовок уведомления"
              />
            </div>

            <div>
              <label className="block text-sm text-gray-500 mb-1">Сообщение *</label>
              <textarea
                value={pushMessage}
                onChange={(e) => setPushMessage(e.target.value)}
                className="w-full px-4 py-2 border border-gray-200 rounded-xl"
                rows={4}
                placeholder="Текст уведомления...&#10;&#10;Поддерживается Markdown: *жирный*, _курсив_"
              />
            </div>

            <div>
              <label className="block text-sm text-gray-500 mb-1">Аудитория</label>
              <select
                value={pushAudience}
                onChange={(e) => setPushAudience(e.target.value)}
                className="w-full px-4 py-2 border border-gray-200 rounded-xl"
              >
                <option value="all">Все пользователи</option>
                <option value="subscribed">С активной подпиской</option>
                <option value="unsubscribed">Без подписки</option>
              </select>
            </div>

            <button
              onClick={handleSendPush}
              disabled={sending || !pushMessage.trim()}
              className="w-full btn btn-primary py-3 disabled:opacity-50"
            >
              {sending ? (
                <span className="flex items-center justify-center gap-2">
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Отправка...
                </span>
              ) : (
                <span className="flex items-center justify-center gap-2">
                  <Send className="w-4 h-4" />
                  Отправить Push
                </span>
              )}
            </button>
          </div>

          {/* Push History */}
          <div className="card p-4">
            <h3 className="font-semibold text-dark mb-3">История отправок</h3>
            {pushHistory.length === 0 ? (
              <p className="text-gray-500 text-sm text-center py-4">Нет отправок</p>
            ) : (
              <div className="space-y-3">
                {pushHistory.map((item) => (
                  <div key={item.id} className="border-b border-gray-100 pb-3 last:border-0">
                    <div className="flex items-start justify-between">
                      <div>
                        {item.title && (
                          <p className="font-medium text-dark">{item.title}</p>
                        )}
                        <p className="text-sm text-gray-600 line-clamp-2">{item.message}</p>
                      </div>
                      <span className="text-xs text-gray-400 whitespace-nowrap ml-2">
                        {formatDate(item.created_at)}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-xs text-gray-400">
                      <span>Отправлено: {item.sent_count}</span>
                      {item.failed_count > 0 && (
                        <span className="text-red-500">Ошибок: {item.failed_count}</span>
                      )}
                      <span>Аудитория: {audienceLabels[item.target_audience] || item.target_audience}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card p-4 bg-yellow-50 border-yellow-200">
            <p className="text-sm text-yellow-700">
              <strong>Совет:</strong> Push уведомления отправляются через Telegram бот.
              In-app уведомления видны только внутри приложения.
            </p>
          </div>
        </>
      )}

      {activeSection === "settings" && (
        <>
          {/* Auto-notification info */}
          <div className="card p-4 bg-blue-50 border-blue-200">
            <p className="text-sm text-blue-700">
              <strong>Авто-уведомления</strong> отправляются автоматически при добавлении нового контента (страны, города, места).
            </p>
          </div>

          {/* Enable/Disable All buttons */}
          <div className="flex gap-2">
            <button
              onClick={async () => {
                hapticFeedback("medium");
                const allOn = {
                  auto_inapp_country: true,
                  auto_inapp_city: true,
                  auto_inapp_place: true,
                  auto_push_country: true,
                  auto_push_city: true,
                  auto_push_place: true,
                  auto_notify_audience: settings.auto_notify_audience
                };
                setSettings(allOn);
                setSettingsSaving(true);
                try {
                  await updateNotificationSettings(allOn);
                  showAlert("Все уведомления включены!");
                } catch (error) {
                  showAlert("Ошибка сохранения");
                } finally {
                  setSettingsSaving(false);
                }
              }}
              className="flex-1 btn btn-primary py-3"
            >
              Включить всё
            </button>
            <button
              onClick={async () => {
                hapticFeedback("medium");
                const allOff = {
                  auto_inapp_country: false,
                  auto_inapp_city: false,
                  auto_inapp_place: false,
                  auto_push_country: false,
                  auto_push_city: false,
                  auto_push_place: false,
                  auto_notify_audience: settings.auto_notify_audience
                };
                setSettings(allOff);
                setSettingsSaving(true);
                try {
                  await updateNotificationSettings(allOff);
                  showAlert("Все уведомления выключены");
                } catch (error) {
                  showAlert("Ошибка сохранения");
                } finally {
                  setSettingsSaving(false);
                }
              }}
              className="flex-1 btn btn-outline py-3"
            >
              Выключить всё
            </button>
          </div>

          {/* In-app auto notifications */}
          <div className="card p-4">
            <h3 className="font-semibold text-dark mb-3 flex items-center gap-2">
              <Bell className="w-4 h-4 text-primary-500" />
              In-app уведомления
            </h3>
            <div className="space-y-1 divide-y divide-gray-100">
              <Toggle
                enabled={settings.auto_inapp_country}
                onChange={(v) => handleSettingChange("auto_inapp_country", v)}
                label="Новая страна"
                sublabel="Уведомлять о добавлении страны"
              />
              <Toggle
                enabled={settings.auto_inapp_city}
                onChange={(v) => handleSettingChange("auto_inapp_city", v)}
                label="Новый город"
                sublabel="Уведомлять о добавлении города"
              />
              <Toggle
                enabled={settings.auto_inapp_place}
                onChange={(v) => handleSettingChange("auto_inapp_place", v)}
                label="Новое место"
                sublabel="Уведомлять о добавлении места"
              />
            </div>
          </div>

          {/* Push auto notifications */}
          <div className="card p-4">
            <h3 className="font-semibold text-dark mb-3 flex items-center gap-2">
              <Send className="w-4 h-4 text-primary-500" />
              Push уведомления (Telegram)
            </h3>
            <div className="space-y-1 divide-y divide-gray-100">
              <Toggle
                enabled={settings.auto_push_country}
                onChange={(v) => handleSettingChange("auto_push_country", v)}
                label="Новая страна"
                sublabel="Push при добавлении страны"
              />
              <Toggle
                enabled={settings.auto_push_city}
                onChange={(v) => handleSettingChange("auto_push_city", v)}
                label="Новый город"
                sublabel="Push при добавлении города"
              />
              <Toggle
                enabled={settings.auto_push_place}
                onChange={(v) => handleSettingChange("auto_push_place", v)}
                label="Новое место"
                sublabel="Push при добавлении места"
              />
            </div>
          </div>

          {/* Audience setting */}
          <div className="card p-4">
            <h3 className="font-semibold text-dark mb-3 flex items-center gap-2">
              <Users className="w-4 h-4 text-primary-500" />
              Аудитория авто-уведомлений
            </h3>
            <select
              value={settings.auto_notify_audience}
              onChange={(e) => handleSettingChange("auto_notify_audience", e.target.value)}
              className="w-full px-4 py-3 border border-gray-200 rounded-xl"
            >
              <option value="all">Все пользователи</option>
              <option value="subscribed">Только с подпиской</option>
              <option value="unsubscribed">Только без подписки</option>
            </select>
            <p className="text-sm text-gray-500 mt-2">
              Выберите, кому будут отправляться авто-уведомления о новом контенте
            </p>
          </div>

          {/* Save status */}
          {settingsSaving && (
            <div className="text-center text-sm text-gray-500">
              Сохранение...
            </div>
          )}
        </>
      )}
    </div>
  );
};



const SupportTab = () => {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [filter, setFilter] = useState('open');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    fetchTickets();
  }, [filter]);

  const fetchTickets = async () => {
    try {
      const response = await getAdminTickets(filter);
      setTickets(response.data);
    } catch (error) {
      console.error('Failed to fetch tickets:', error);
    } finally {
      setLoading(false);
    }
  };

  const openTicket = async (ticket) => {
    setSelectedTicket(ticket);
    try {
      const response = await getSupportTicket(ticket.id);
      setMessages(response.data.messages);
    } catch (error) {
      console.error('Failed to fetch messages:', error);
    }
  };

  const handleSend = async () => {
    if (!newMessage.trim() || sending) return;
    setSending(true);
    try {
      await sendSupportMessage(selectedTicket.id, newMessage);
      setNewMessage('');
      const response = await getSupportTicket(selectedTicket.id);
      setMessages(response.data.messages);
      fetchTickets();
    } catch (error) {
      console.error('Failed to send:', error);
    } finally {
      setSending(false);
    }
  };

  const handleClose = async () => {
    try {
      await closeSupportTicket(selectedTicket.id);
      setSelectedTicket(null);
      fetchTickets();
    } catch (error) {
      console.error('Failed to close:', error);
    }
  };

  if (selectedTicket) {
    return (
      <div className="space-y-4">
        <button onClick={() => setSelectedTicket(null)} className="text-primary-500 text-sm">← Назад к списку</button>
        <div className="card p-4">
          <div className="flex justify-between items-start mb-3">
            <div>
              <h3 className="font-semibold text-gray-900">{selectedTicket.subject}</h3>
              <p className="text-sm text-gray-500">{selectedTicket.first_name} {selectedTicket.last_name} (@{selectedTicket.username})</p>
            </div>
            {selectedTicket.status === 'open' && (
              <button onClick={handleClose} className="text-xs text-red-500">Закрыть</button>
            )}
          </div>
          <div className="space-y-3 max-h-80 overflow-y-auto mb-4">
            {messages.map(msg => (
              <div key={msg.id} className={msg.sender_type === 'admin' ? 'ml-8' : 'mr-8'}>
                <div className={(msg.sender_type === 'admin' ? 'bg-primary-500 text-white' : 'bg-gray-200 text-gray-800') + ' p-3 rounded-xl text-sm'}>
                  {msg.message}
                </div>
                <p className="text-xs text-gray-500 mt-1">{new Date(msg.created_at).toLocaleString('ru-RU')}</p>
              </div>
            ))}
          </div>
          {selectedTicket.status === 'open' && (
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Ответ..."
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                className="flex-1 p-2 border rounded-lg text-sm"
              />
              <button onClick={handleSend} disabled={sending} className="btn btn-primary text-sm px-4">
                {sending ? '...' : 'Отправить'}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {['open', 'closed', 'all'].map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={(filter === f ? 'bg-primary-500 text-white' : 'bg-gray-200 text-gray-700') + ' px-3 py-1 rounded-full text-sm font-medium'}
          >
            {f === 'open' ? 'Открытые' : f === 'closed' ? 'Закрытые' : 'Все'}
          </button>
        ))}
      </div>
      {loading ? (
        <div className="space-y-2">{[1,2,3].map(i => <div key={i} className="h-16 skeleton rounded-xl" />)}</div>
      ) : tickets.length === 0 ? (
        <p className="text-gray-500 text-center py-8">Нет обращений</p>
      ) : (
        <div className="space-y-2">
          {tickets.map(t => (
            <button key={t.id} onClick={() => openTicket(t)} className="w-full card p-3 text-left">
              <div className="flex justify-between">
                <span className="font-medium truncate text-gray-900">{t.subject}</span>
                <span className={(t.status === 'open' ? 'text-amber-500' : 'text-green-500') + ' text-xs'}>{t.status === 'open' ? 'Открыто' : 'Закрыто'}</span>
              </div>
              <p className="text-sm text-gray-500">{t.first_name} @{t.username}</p>
              {t.last_message && <p className="text-xs text-gray-400 truncate mt-1">{t.last_message}</p>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminPage;