import SortableList from '../components/SortableList';
import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3, Users, Globe, MapPin, Layers, Plus, Edit2, Trash2,
  ChevronRight, ChevronDown, Download, Search, UserCheck, UserX,
  TrendingUp, DollarSign, Calendar, Bell, Image, Link as LinkIcon,
  X, Save, ArrowUp, ArrowDown, Eye, Send, Upload, Video
} from 'lucide-react';
import {
  getAdminStats, getAdminUsers, getAdminContent, getUserHistory,
  createCountry, updateCountry, deleteCountry,
  createCity, updateCity, deleteCity,
  createPlace, updatePlace, deletePlace, getAdminPlace,
  createCategory, updateCategory, deleteCategory,
  grantSubscription, revokeSubscription, setUserAdmin, setUserModerator,
  uploadMedia, uploadCover, deleteMedia, addMediaUrl, addLink, deleteLink,
  uploadCountryCover, uploadCityCover,
  sendNotification,
  reorderCountries, reorderCities, reorderPlaces, reorderCategories
} from '../api';
import { useTelegram } from '../hooks/useTelegram';

const AdminPage = ({ user }) => {
  const navigate = useNavigate();
  const { setBackButton, hideBackButton, showConfirm, showAlert, hapticFeedback } = useTelegram();

  // Определяем роль: админ имеет полный доступ, модератор - только контент
  const isAdmin = user?.isAdmin;
  const isModerator = user?.isModerator && !user?.isAdmin;

  // Модератор по умолчанию видит контент
  const [activeTab, setActiveTab] = useState(isModerator ? 'content' : 'stats');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setBackButton(() => navigate('/'), true);
    return () => hideBackButton();
  }, []);

  // Вкладки зависят от роли
  const allTabs = [
    { id: 'stats', label: 'Статистика', icon: BarChart3, adminOnly: true },
    { id: 'users', label: 'Пользователи', icon: Users, adminOnly: true },
    { id: 'content', label: 'Контент', icon: Globe, adminOnly: false },
    { id: 'notify', label: 'Уведомления', icon: Bell, adminOnly: true },
  ];

  // Модератор видит только контент, админ - всё
  const tabs = isAdmin ? allTabs : allTabs.filter(tab => !tab.adminOnly);

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      {/* Header */}
      <div className="bg-white border-b border-gray-100 p-4">
        <h1 className="text-xl font-bold text-dark">
          {isModerator ? 'Панель модератора' : 'Админ-панель'}
        </h1>
        {isModerator && (
          <p className="text-xs text-gray-500 mt-1">Управление контентом</p>
        )}
      </div>

      {/* Tabs */}
      <div className="bg-white border-b border-gray-100 px-2 overflow-x-auto">
        <div className="flex gap-1">
          {tabs.map((tab) => (
            <button type="button"
              key={tab.id}
              onClick={() => { hapticFeedback('light'); setActiveTab(tab.id); }}
              className={`flex items-center gap-2 px-3 py-3 border-b-2 transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'border-primary-500 text-primary-500'
                  : 'border-transparent text-gray-500'
              }`}
            >
              <tab.icon className="w-4 h-4" />
              <span className="text-sm font-medium">{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="p-4">
        {activeTab === 'stats' && isAdmin && <StatsTab />}
        {activeTab === 'users' && isAdmin && <UsersTab />}
        {activeTab === 'content' && <ContentTab />}
        {activeTab === 'notify' && isAdmin && <NotifyTab />}
      </div>
    </div>
  );
};

// ==================== STATS TAB ====================
const StatsTab = () => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      const response = await getAdminStats();
      setStats(response.data);
    } catch (error) {
      console.error('Failed to fetch stats:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="h-20 skeleton rounded-xl" />)}</div>;
  }

  if (!stats) return <p className="text-gray-500 text-center py-8">Не удалось загрузить статистику</p>;

  const statCards = [
    { label: 'Всего пользователей', value: stats.users?.total || 0, icon: Users, color: 'blue' },
    { label: 'Активных подписок', value: stats.subscriptions?.active || 0, icon: UserCheck, color: 'green' },
    { label: 'Новых за месяц', value: stats.users?.newMonth || 0, icon: TrendingUp, color: 'purple' },
    { label: 'Выручка за месяц', value: `${stats.revenue?.thisMonth || 0}₽`, icon: DollarSign, color: 'yellow' },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        {statCards.map((stat, index) => (
          <div key={index} className="card p-4">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 bg-${stat.color}-100`}>
              <stat.icon className={`w-5 h-5 text-${stat.color}-600`} />
            </div>
            <p className="text-2xl font-bold text-dark">{stat.value}</p>
            <p className="text-xs text-gray-500">{stat.label}</p>
          </div>
        ))}
      </div>

      <div className="card p-4">
        <h3 className="font-semibold text-dark mb-3">Контент</h3>
        <div className="flex justify-around">
          <div className="text-center">
            <p className="text-2xl font-bold text-primary-500">{stats.content?.countries || 0}</p>
            <p className="text-xs text-gray-500">Стран</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-primary-500">{stats.content?.cities || 0}</p>
            <p className="text-xs text-gray-500">Городов</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-primary-500">{stats.content?.places || 0}</p>
            <p className="text-xs text-gray-500">Мест</p>
          </div>
        </div>
      </div>

      <div className="flex gap-3">
        <a href="/api/admin/export/users" className="flex-1 btn btn-outline text-sm py-3" download>
          <Download className="w-4 h-4 mr-2" /> Экспорт
        </a>
      </div>
    </div>
  );
};

// ==================== USERS TAB ====================
const UsersTab = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUser, setSelectedUser] = useState(null);
  const [userHistory, setUserHistory] = useState(null);
  const { showConfirm, showAlert, hapticFeedback } = useTelegram();

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async (search = '') => {
    setLoading(true);
    try {
      const response = await getAdminUsers({ search });
      setUsers(response.data.users || []);
    } catch (error) {
      console.error('Failed to fetch users:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = () => {
    fetchUsers(searchQuery);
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

  const handleGrantSub = async (userId, days) => {
    hapticFeedback('medium');
    try {
      await grantSubscription(userId, days);
      showAlert(`Подписка на ${days} дней добавлена!`);
      fetchUsers(searchQuery);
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
          fetchUsers(searchQuery);
        } catch (error) {
          showAlert('Ошибка');
        }
      }
    });
  };

  const handleToggleAdmin = async (userId, currentIsAdmin) => {
    showConfirm(currentIsAdmin ? 'Убрать права админа?' : 'Сделать администратором?', async (confirmed) => {
      if (confirmed) {
        try {
          await setUserAdmin(userId, !currentIsAdmin);
          showAlert(currentIsAdmin ? 'Права админа убраны' : 'Пользователь стал админом');
          fetchUsers(searchQuery);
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
          fetchUsers(searchQuery);
        } catch (error) {
          showAlert('Ошибка');
        }
      }
    });
  };

  return (
    <div className="space-y-4">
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

      {loading ? (
        <div className="space-y-2">{[1,2,3].map(i => <div key={i} className="h-16 skeleton rounded-xl" />)}</div>
      ) : (
        <div className="space-y-2">
          {users.map((u) => (
            <div key={u.id} className="card p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center">
                    {u.is_admin ? '👑' : u.is_moderator ? '🛡️' : '👤'}
                  </div>
                  <div>
                    <p className="font-medium text-dark text-sm">{u.first_name} {u.last_name}</p>
                    <p className="text-xs text-gray-500">
                      {u.username ? `@${u.username}` : `ID: ${u.telegram_id}`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {u.subscription_expires && new Date(u.subscription_expires) > new Date() ? (
                    <span className={`px-2 py-1 text-xs rounded-full ${u.has_vip_access ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'}`}>
                      {u.tier_name || '✓'}
                    </span>
                  ) : (
                    <span className="px-2 py-1 bg-gray-100 text-gray-500 text-xs rounded-full">—</span>
                  )}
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
                    {u.subscription_expires && (
                      <>
                        <p>Подписка до: {new Date(u.subscription_expires).toLocaleDateString('ru-RU')}</p>
                        {u.tier_name && <p>Тариф: <span className={`font-medium ${u.has_vip_access ? 'text-amber-600' : 'text-green-600'}`}>{u.tier_name}</span></p>}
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
                              <p key={p.id}>{p.amount}₽ — {p.status} ({new Date(p.created_at).toLocaleDateString('ru-RU')})</p>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button onClick={() => handleGrantSub(u.id, 30)} className="text-xs px-3 py-1.5 bg-green-100 text-green-700 rounded-lg">+30 дней</button>
                    <button onClick={() => handleGrantSub(u.id, 365)} className="text-xs px-3 py-1.5 bg-green-100 text-green-700 rounded-lg">+1 год</button>
                    {u.subscription_expires && new Date(u.subscription_expires) > new Date() && (
                      <button onClick={() => handleRevokeSub(u.id)} className="text-xs px-3 py-1.5 bg-red-100 text-red-700 rounded-lg">− Подписка</button>
                    )}
                    <button onClick={() => handleToggleModerator(u.id, u.is_moderator)} className="text-xs px-3 py-1.5 bg-blue-100 text-blue-700 rounded-lg">
                      {u.is_moderator ? '− Модератор' : '+ Модератор'}
                    </button>
                    <button onClick={() => handleToggleAdmin(u.id, u.is_admin)} className="text-xs px-3 py-1.5 bg-purple-100 text-purple-700 rounded-lg">
                      {u.is_admin ? '− Админ' : '+ Админ'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}

          {users.length === 0 && <p className="text-gray-500 text-center py-8">Пользователи не найдены</p>}
        </div>
      )}
    </div>
  );
};

// ==================== CONTENT TAB ====================
const ContentTab = () => {
  const [content, setContent] = useState({ countries: [], cities: [], categories: [], places: [] });
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState('countries');
  const [editModal, setEditModal] = useState(null);
  const [formData, setFormData] = useState({});
  const [selectedCountry, setSelectedCountry] = useState(null);
  const [selectedCity, setSelectedCity] = useState(null);
  const { showConfirm, showAlert, hapticFeedback } = useTelegram();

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
    showConfirm('Удалить?', async (confirmed) => {
      if (confirmed) {
        try {
          if (type === 'country') await deleteCountry(id);
          else if (type === 'city') await deleteCity(id);
          else if (type === 'category') await deleteCategory(id);
          else if (type === 'place') await deletePlace(id);
          fetchContent();
          showAlert('Удалено');
        } catch (error) {
          showAlert('Ошибка удаления');
        }
      }
    });
  };

  const filteredCities = selectedCountry
    ? content.cities.filter(c => c.country_id === selectedCountry)
    : content.cities;

  const filteredPlaces = selectedCity
    ? content.places.filter(p => p.city_id === selectedCity)
    : content.places;

  // Reorder handlers
  const handleReorderCountries = async (newItems, reorderedItems) => {
    setContent(prev => ({ ...prev, countries: newItems }));
    try {
      await reorderCountries(reorderedItems);
    } catch (error) {
      console.error('Reorder error:', error);
      fetchContent(); // Refresh on error
    }
  };

  const handleReorderCities = async (newItems, reorderedItems) => {
    if (selectedCountry) {
      // Update only filtered cities, keep others
      const otherCities = content.cities.filter(c => c.country_id !== selectedCountry);
      setContent(prev => ({ ...prev, cities: [...otherCities, ...newItems].sort((a, b) => a.position - b.position) }));
    } else {
      setContent(prev => ({ ...prev, cities: newItems }));
    }
    try {
      await reorderCities(reorderedItems);
    } catch (error) {
      console.error('Reorder error:', error);
      fetchContent();
    }
  };

  const handleReorderPlaces = async (newItems, reorderedItems) => {
    if (selectedCity) {
      const otherPlaces = content.places.filter(p => p.city_id !== selectedCity);
      setContent(prev => ({ ...prev, places: [...otherPlaces, ...newItems].sort((a, b) => a.position - b.position) }));
    } else {
      setContent(prev => ({ ...prev, places: newItems }));
    }
    try {
      await reorderPlaces(reorderedItems);
    } catch (error) {
      console.error('Reorder error:', error);
      fetchContent();
    }
  };

  const handleReorderCategories = async (newItems, reorderedItems) => {
    setContent(prev => ({ ...prev, categories: newItems }));
    try {
      await reorderCategories(reorderedItems);
    } catch (error) {
      console.error('Reorder error:', error);
      fetchContent();
    }
  };

  if (loading) {
    return <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="h-16 skeleton rounded-xl" />)}</div>;
  }

  return (
    <div className="space-y-4">
      {/* Section tabs */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {[
          { id: 'countries', label: 'Страны', icon: Globe },
          { id: 'cities', label: 'Города', icon: MapPin },
          { id: 'places', label: 'Места', icon: Layers },
          { id: 'categories', label: 'Категории', icon: Layers },
        ].map((section) => (
          <button type="button"
            key={section.id}
            onClick={() => { setActiveSection(section.id); hapticFeedback('light'); }}
            className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm whitespace-nowrap ${
              activeSection === section.id ? 'bg-primary-500 text-white' : 'bg-gray-100 text-gray-700'
            }`}
          >
            <section.icon className="w-4 h-4" />
            {section.label}
          </button>
        ))}
      </div>

      {/* Countries */}
      {activeSection === 'countries' && (
        <div className="space-y-2">
          <button onClick={() => openModal('country', 'create')} className="w-full card p-3 flex items-center justify-center gap-2 text-primary-500 border-2 border-dashed border-primary-200">
            <Plus className="w-5 h-5" /> Добавить страну
          </button>
          <SortableList
            items={content.countries}
            onReorder={handleReorderCountries}
            keyExtractor={(item) => item.id}
            renderItem={(item) => (
              <div className="card p-3 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  
                  <span className="text-2xl">{item.flag || '🌍'}</span>
                  <div>
                    <p className="font-medium text-dark">{item.name}</p>
                    <p className="text-xs text-gray-500">Позиция: {item.position}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => { setSelectedCountry(item.id); setActiveSection('cities'); }} className="p-2 text-primary-500">
                    <Eye className="w-4 h-4" />
                  </button>
                  <button onClick={() => openModal('country', 'edit', item)} className="p-2 text-gray-400">
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button onClick={() => handleDelete('country', item.id)} className="p-2 text-red-400">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          />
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
          <SortableList
            items={filteredCities}
            onReorder={handleReorderCities}
            keyExtractor={(item) => item.id}
            renderItem={(item) => (
              <div className="card p-3 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  
                  <div>
                    <p className="font-medium text-dark">{item.name}</p>
                    <p className="text-xs text-gray-500">{item.country_flag} {item.country_name} • Поз: {item.position}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => { setSelectedCity(item.id); setActiveSection('places'); }} className="p-2 text-primary-500">
                    <Eye className="w-4 h-4" />
                  </button>
                  <button onClick={() => openModal('city', 'edit', item)} className="p-2 text-gray-400">
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button onClick={() => handleDelete('city', item.id)} className="p-2 text-red-400">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          />
        </div>
      )}

      {/* Places */}
      {activeSection === 'places' && (
        <div className="space-y-2">
          {selectedCity && (
            <div className="flex items-center gap-2 mb-2">
              <button onClick={() => setSelectedCity(null)} className="text-xs text-primary-500">← Все города</button>
              <span className="text-xs text-gray-500">
                {content.cities.find(c => c.id === selectedCity)?.name}
              </span>
            </div>
          )}
          <button onClick={() => openModal('place', 'create')} className="w-full card p-3 flex items-center justify-center gap-2 text-primary-500 border-2 border-dashed border-primary-200">
            <Plus className="w-5 h-5" /> Добавить место
          </button>
          <SortableList
            items={filteredPlaces}
            onReorder={handleReorderPlaces}
            keyExtractor={(item) => item.id}
            renderItem={(item) => (
              <div className="card p-3 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  
                  <div>
                    <p className="font-medium text-dark">{item.category_icon} {item.name}</p>
                    <p className="text-xs text-gray-500">{item.city_name} • {item.category_name} • Поз: {item.position}</p>
                  </div>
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
            )}
          />
        </div>
      )}

      {/* Categories */}
      {activeSection === 'categories' && (
        <div className="space-y-2">
          <button onClick={() => openModal('category', 'create')} className="w-full card p-3 flex items-center justify-center gap-2 text-primary-500 border-2 border-dashed border-primary-200">
            <Plus className="w-5 h-5" /> Добавить категорию
          </button>
          <SortableList
            items={content.categories}
            onReorder={handleReorderCategories}
            keyExtractor={(item) => item.id}
            renderItem={(item) => (
              <div className="card p-3 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="text-xl">{item.icon}</span>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-dark">{item.name}</p>
                      {item.is_vip && (
                        <span className="px-1.5 py-0.5 bg-amber-100 text-amber-700 text-xs rounded font-medium">VIP</span>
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
            )}
          />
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
  const [mediaFiles, setMediaFiles] = useState([]);
  const [placeMedia, setPlaceMedia] = useState([]);
  const [placeLinks, setPlaceLinks] = useState([]);
  const [newLink, setNewLink] = useState({ title: '', url: '' });
  const [videoUrl, setVideoUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [coverUploading, setCoverUploading] = useState(false);
  const fileInputRef = useRef(null);
  const coverInputRef = useRef(null);
  const countryCityCoverRef = useRef(null);
  const modalRef = useRef(null);
  const { showAlert } = useTelegram();

  // Fix body scroll lock
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    const originalPosition = document.body.style.position;
    const originalTop = document.body.style.top;
    const originalWidth = document.body.style.width;
    const scrollY = window.scrollY;

    document.body.style.overflow = 'hidden';
    document.body.style.position = 'fixed';
    document.body.style.top = `-${scrollY}px`;
    document.body.style.width = '100%';

    return () => {
      document.body.style.overflow = originalOverflow;
      document.body.style.position = originalPosition;
      document.body.style.top = originalTop;
      document.body.style.width = originalWidth;
      window.scrollTo(0, scrollY);
    };
  }, []);

  useEffect(() => {
    if (editModal.type === 'place' && editModal.mode === 'edit' && editModal.id) {
      fetchPlaceDetails();
    }
  }, [editModal]);

  const fetchPlaceDetails = async () => {
    try {
      const response = await getAdminPlace(editModal.id);
      setPlaceMedia(response.data.media || []);
      setPlaceLinks(response.data.links || []);
    } catch (error) {
      console.error('Failed to fetch place details:', error);
    }
  };

  const handleFileSelect = async (e) => {
    const files = Array.from(e.target.files);
    if (!editModal.id) {
      showAlert('Сначала сохраните место, затем добавьте медиа');
      return;
    }

    setUploading(true);
    for (const file of files) {
      try {
        const formData = new FormData();
        formData.append('file', file);
        await uploadMedia(editModal.id, formData);
      } catch (error) {
        console.error('Upload error:', error);
      }
    }
    setUploading(false);
    fetchPlaceDetails();
  };

  const handleCoverSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!editModal.id) {
      showAlert('Сначала сохраните место, затем загрузите обложку');
      return;
    }

    setCoverUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const response = await uploadCover(editModal.id, formData);
      setFormData(prev => ({ ...prev, cover_image: response.data.cover_image }));
      showAlert('Обложка загружена!');
    } catch (error) {
      console.error('Cover upload error:', error);
      showAlert('Ошибка загрузки обложки');
    }
    setCoverUploading(false);
  };

  // Handler for country/city cover upload
  const handleCountryCityCoverSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!editModal.id) {
      showAlert('Сначала сохраните, затем загрузите обложку');
      return;
    }

    setCoverUploading(true);
    try {
      const formDataObj = new FormData();
      formDataObj.append('file', file);

      let response;
      if (editModal.type === 'country') {
        response = await uploadCountryCover(editModal.id, formDataObj);
      } else if (editModal.type === 'city') {
        response = await uploadCityCover(editModal.id, formDataObj);
      }

      if (response) {
        setFormData(prev => ({ ...prev, cover_image: response.data.cover_image }));
        showAlert('Обложка загружена!');
      }
    } catch (error) {
      console.error('Cover upload error:', error);
      showAlert('Ошибка загрузки обложки');
    }
    setCoverUploading(false);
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
      showAlert('Ошибка удаления');
    }
  };

  const handleAddVideoUrl = async () => {
    if (!videoUrl.trim()) return;
    if (!editModal.id) {
      showAlert('Сначала сохраните место');
      return;
    }
    try {
      // Extract thumbnail for YouTube
      let thumbnail = null;
      const youtubeMatch = videoUrl.match(/(?:youtube\.com\/(?:embed\/|watch\?v=)|youtu\.be\/)([\w-]+)/);
      if (youtubeMatch) {
        thumbnail = `https://img.youtube.com/vi/${youtubeMatch[1]}/hqdefault.jpg`;
      }
      await addMediaUrl(editModal.id, { url: videoUrl, type: 'video', thumbnail });
      setVideoUrl('');
      fetchPlaceDetails();
    } catch (error) {
      showAlert('Ошибка добавления видео');
    }
  };

  const titles = {
    country: { create: 'Новая страна', edit: 'Редактировать страну' },
    city: { create: 'Новый город', edit: 'Редактировать город' },
    category: { create: 'Новая категория', edit: 'Редактировать категорию' },
    place: { create: 'Новое место', edit: 'Редактировать место' },
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-end z-50" onClick={onClose}>
      <div className="bg-white w-full rounded-t-3xl p-4 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-dark">{titles[editModal.type][editModal.mode]}</h3>
          <button onClick={onClose} className="p-2"><X className="w-5 h-5 text-gray-400" /></button>
        </div>

        <div className="space-y-4">
          {/* Common: Name */}
          <div>
            <label className="block text-sm text-gray-500 mb-1">Название</label>
            <input
              type="text"
              value={formData.name || ''}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" className="w-full px-4 py-3 border border-gray-200 rounded-xl" placeholder="Название"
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
                autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" className="w-full px-4 py-3 border border-gray-200 rounded-xl"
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
                autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" className="w-full px-4 py-3 border border-gray-200 rounded-xl"
                placeholder="🇷🇺"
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
                autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" className="w-full px-4 py-3 border border-gray-200 rounded-xl"
              >
                <option value="">Выберите страну</option>
                {content.countries.map((c) => (
                  <option key={c.id} value={c.id}>{c.flag} {c.name}</option>
                ))}
              </select>
            </div>
          )}

          {/* Category: Icon & Color */}
          {editModal.type === 'category' && (
            <>
              <div>
                <label className="block text-sm text-gray-500 mb-1">Иконка (эмодзи)</label>
                <input
                  type="text"
                  value={formData.icon || ''}
                  onChange={(e) => setFormData({ ...formData, icon: e.target.value })}
                  autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" className="w-full px-4 py-3 border border-gray-200 rounded-xl"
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
              <div className="flex items-center gap-3 p-3 bg-amber-50 rounded-xl">
                <input
                  type="checkbox"
                  id="is_vip"
                  checked={formData.is_vip || false}
                  onChange={(e) => setFormData({ ...formData, is_vip: e.target.checked })}
                  className="w-5 h-5 text-amber-500 rounded"
                />
                <label htmlFor="is_vip" className="text-sm text-gray-700">
                  <span className="font-medium">VIP категория</span>
                  <span className="text-xs text-gray-500 block">Доступна только для тарифа "1 год + VIP"</span>
                </label>
              </div>
            </>
          )}

          {/* Country/City: Cover image */}
          {(editModal.type === 'country' || editModal.type === 'city') && (
            <div>
              <label className="block text-sm text-gray-500 mb-2">Обложка</label>
              {formData.cover_image && (
                <div className="mb-2 relative inline-block">
                  <img
                    src={formData.cover_image.startsWith('/') ? formData.cover_image : formData.cover_image}
                    alt="Обложка"
                    className="w-32 h-24 object-cover rounded-lg border"
                    onError={(e) => { e.target.style.display = 'none'; }}
                  />
                </div>
              )}
              <div className="flex gap-2 mb-2">
                <button
                  type="button"
                  onClick={() => countryCityCoverRef.current?.click()}
                  disabled={coverUploading || !editModal.id}
                  className="px-4 py-2 bg-primary-500 text-white rounded-lg text-sm disabled:opacity-50 flex items-center gap-2"
                >
                  <Upload className="w-4 h-4" />
                  {coverUploading ? 'Загрузка...' : 'Загрузить фото'}
                </button>
                {!editModal.id && (
                  <span className="text-xs text-gray-400 self-center">Сохраните для загрузки</span>
                )}
              </div>
              <input
                ref={countryCityCoverRef}
                type="file"
                accept="image/*"
                onChange={handleCountryCityCoverSelect}
                className="hidden"
              />
              <input
                type="text"
                value={formData.cover_image || ''}
                onChange={(e) => setFormData({ ...formData, cover_image: e.target.value })}
                autoComplete="off"
                className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm"
                placeholder="Или вставьте URL: https://..."
              />
            </div>
          )}

          {/* Place: City, Category, fields */}
          {editModal.type === 'place' && (
            <>
              <div>
                <label className="block text-sm text-gray-500 mb-1">Город</label>
                <select
                  value={formData.city_id || selectedCity || ''}
                  onChange={(e) => setFormData({ ...formData, city_id: parseInt(e.target.value) })}
                  autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" className="w-full px-4 py-3 border border-gray-200 rounded-xl"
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
                  autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" className="w-full px-4 py-3 border border-gray-200 rounded-xl"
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
                  <input
                    type="text"
                    value={formData.name_en || ''}
                    onChange={(e) => setFormData({ ...formData, name_en: e.target.value })}
                    autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                    placeholder="Name in English"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Название (местный язык)</label>
                  <input
                    type="text"
                    value={formData.name_local || ''}
                    onChange={(e) => setFormData({ ...formData, name_local: e.target.value })}
                    autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                    placeholder="金茂大厦 / برج خليفة"
                  />
                </div>
              </div>

              {/* Multi-language addresses */}
              <div className="bg-green-50 p-3 rounded-xl space-y-3">
                <p className="text-xs text-green-600 font-medium">Адрес на разных языках</p>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Адрес (RU)</label>
                  <input
                    type="text"
                    value={formData.address || ''}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                    placeholder="Адрес на русском"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Адрес (EN)</label>
                  <input
                    type="text"
                    value={formData.address_en || ''}
                    onChange={(e) => setFormData({ ...formData, address_en: e.target.value })}
                    autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                    placeholder="Address in English"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Адрес (местный язык)</label>
                  <input
                    type="text"
                    value={formData.address_local || ''}
                    onChange={(e) => setFormData({ ...formData, address_local: e.target.value })}
                    autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                    placeholder="上海市浦东新区世纪大道88号"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm text-gray-500 mb-1">Телефон</label>
                <input
                  type="text"
                  value={formData.phone || ''}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" className="w-full px-4 py-3 border border-gray-200 rounded-xl"
                  placeholder="+7..."
                />
              </div>
              <div>
                <label className="block text-sm text-gray-500 mb-1">Сайт</label>
                <input
                  type="text"
                  value={formData.website || ''}
                  onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                  autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" className="w-full px-4 py-3 border border-gray-200 rounded-xl"
                  placeholder="https://..."
                />
              </div>
              <div>
                <label className="block text-sm text-gray-500 mb-1">Ценовая категория</label>
                <select
                  value={formData.price_range || ''}
                  onChange={(e) => setFormData({ ...formData, price_range: e.target.value })}
                  autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" className="w-full px-4 py-3 border border-gray-200 rounded-xl"
                >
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
                <textarea
                  value={formData.working_hours || ''}
                  onChange={(e) => setFormData({ ...formData, working_hours: e.target.value })}
                  onKeyDown={(e) => e.stopPropagation()}
                  autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" className="w-full px-4 py-3 border border-gray-200 rounded-xl"
                  rows={3}
                  placeholder="Пн-Пт: 10:00-22:00
Сб-Вс: 11:00-23:00"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-500 mb-1">Советы</label>
                <textarea
                  value={formData.tips || ''}
                  onChange={(e) => setFormData({ ...formData, tips: e.target.value })}
                  onKeyDown={(e) => e.stopPropagation()}
                  autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" className="w-full px-4 py-3 border border-gray-200 rounded-xl"
                  rows={2}
                  placeholder="Полезные советы..."
                />
              </div>
              {/* Cover image section */}
              <div>
                <label className="block text-sm text-gray-500 mb-2">Обложка</label>
                {formData.cover_image && (
                  <div className="mb-2 relative inline-block">
                    <img
                      src={formData.cover_image.startsWith('/') ? formData.cover_image : formData.cover_image}
                      alt="Обложка"
                      className="w-32 h-24 object-cover rounded-lg border"
                      onError={(e) => { e.target.style.display = 'none'; }}
                    />
                  </div>
                )}
                <div className="flex gap-2 mb-2">
                  <button
                    type="button"
                    onClick={() => coverInputRef.current?.click()}
                    disabled={coverUploading || !editModal.id}
                    className="px-4 py-2 bg-primary-500 text-white rounded-lg text-sm disabled:opacity-50 flex items-center gap-2"
                  >
                    <Upload className="w-4 h-4" />
                    {coverUploading ? 'Загрузка...' : 'Загрузить фото'}
                  </button>
                  {!editModal.id && (
                    <span className="text-xs text-gray-400 self-center">Сохраните место для загрузки</span>
                  )}
                </div>
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleCoverSelect}
                  className="hidden"
                />
                <input
                  type="text"
                  value={formData.cover_image || ''}
                  onChange={(e) => setFormData({ ...formData, cover_image: e.target.value })}
                  autoComplete="off"
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm"
                  placeholder="Или вставьте URL: https://..."
                />
              </div>

              {/* Media section */}
              <div>
                <label className="block text-sm text-gray-500 mb-2">Фото и видео</label>
                {editModal.mode === 'create' ? (
                  <p className="text-xs text-gray-400 bg-gray-50 p-3 rounded-lg">
                    💡 Сохраните место, чтобы добавить фото и видео
                  </p>
                ) : (
                  <>
                  <div className="flex flex-wrap gap-2 mb-2">
                    {placeMedia.map((media) => (
                      <div key={media.id} className="relative w-20 h-20">
                        {media.type === 'video' ? (
                          <div className="w-full h-full bg-gray-100 rounded-lg flex items-center justify-center">
                            <Video className="w-6 h-6 text-gray-400" />
                          </div>
                        ) : (
                          <img src={media.thumbnail || media.url} alt="" className="w-full h-full object-cover rounded-lg" />
                        )}
                        <button type="button"
                          onClick={() => handleDeleteMedia(media.id)}
                          className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                    <button type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-20 h-20 border-2 border-dashed border-gray-300 rounded-lg flex items-center justify-center text-gray-400"
                      disabled={uploading}
                    >
                      {uploading ? '...' : <Plus className="w-6 h-6" />}
                    </button>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/*,video/*"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                  {/* Video URL input */}
                  <div className="flex gap-2 mt-3">
                    <input
                      type="text"
                      value={videoUrl}
                      onChange={(e) => setVideoUrl(e.target.value)}
                      autoComplete="off"
                      className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm"
                      placeholder="YouTube URL (https://youtube.com/...)"
                    />
                    <button type="button"
                      onClick={handleAddVideoUrl}
                      disabled={!videoUrl.trim()}
                      className="px-3 py-2 bg-red-500 text-white rounded-lg disabled:opacity-50"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                  </div>
                  </>
                )}
              </div>

              {/* Links section */}
              <div>
                <label className="block text-sm text-gray-500 mb-2">Ссылки</label>
                {editModal.mode === 'create' ? (
                  <p className="text-xs text-gray-400 bg-gray-50 p-3 rounded-lg">
                    💡 Сохраните место, чтобы добавить ссылки
                  </p>
                ) : (
                  <>
                  <div className="space-y-2 mb-2">
                    {placeLinks.map((link) => (
                      <div key={link.id} className="flex items-center gap-2 bg-gray-50 p-2 rounded-lg">
                        <LinkIcon className="w-4 h-4 text-gray-400" />
                        <span className="flex-1 text-sm truncate">{link.title}</span>
                        <button onClick={() => handleDeleteLink(link.id)} className="text-red-400">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={newLink.title}
                      onChange={(e) => setNewLink({ ...newLink, title: e.target.value })}
                      className="w-full px-4 py-3 border border-gray-200 rounded-xl text-base"
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck="false"
                      placeholder="Название ссылки"
                    />
                    <input
                      type="url"
                      value={newLink.url}
                      onChange={(e) => setNewLink({ ...newLink, url: e.target.value })}
                      className="w-full px-4 py-3 border border-gray-200 rounded-xl text-base"
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck="false"
                      placeholder="https://..."
                    />
                    <button
                      type="button"
                      onClick={() => {
                        console.log('Add link clicked', newLink);
                        handleAddLink();
                      }}
                      disabled={!newLink.title || !newLink.url}
                      className="w-full py-3 bg-primary-500 text-white rounded-xl font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Добавить ссылку
                    </button>
                  </div>
                  </>
                )}
              </div>
            </>
          )}

          {/* Common: Description */}
          {editModal.type !== 'category' && (
            <div>
              <label className="block text-sm text-gray-500 mb-1">Описание</label>
              <textarea
                value={formData.description || ''}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                onKeyDown={(e) => e.stopPropagation()}
                autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" className="w-full px-4 py-3 border border-gray-200 rounded-xl"
                rows={5}
                placeholder="Описание места..."
              />
            </div>
          )}

          {/* Common: Position */}
          <div>
            <label className="block text-sm text-gray-500 mb-1">Позиция (порядок отображения)</label>
            <input
              type="number"
              value={formData.position || 0}
              onChange={(e) => setFormData({ ...formData, position: parseInt(e.target.value) || 0 })}
              autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" className="w-full px-4 py-3 border border-gray-200 rounded-xl"
              placeholder="0"
            />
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

// ==================== NOTIFY TAB ====================
const NotifyTab = () => {
  const [message, setMessage] = useState('');
  const [onlySubscribed, setOnlySubscribed] = useState(false);
  const [sending, setSending] = useState(false);
  const { showAlert, hapticFeedback } = useTelegram();

  const handleSend = async () => {
    if (!message.trim()) {
      showAlert('Введите сообщение');
      return;
    }

    hapticFeedback('medium');
    setSending(true);

    try {
      const response = await sendNotification(message, onlySubscribed);
      showAlert(response.data.message || 'Уведомление отправлено!');
      setMessage('');
    } catch (error) {
      showAlert('Ошибка отправки');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="card p-4">
        <h3 className="font-semibold text-dark mb-3">Отправить уведомление</h3>

        <div className="space-y-4">
          <div>
            <label className="block text-sm text-gray-500 mb-2">Сообщение</label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
              autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" className="w-full px-4 py-3 border border-gray-200 rounded-xl"
              rows={4}
              placeholder="Текст уведомления...

Поддерживается HTML: <b>жирный</b>, <i>курсив</i>, <a href='url'>ссылка</a>"
            />
          </div>

          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={onlySubscribed}
              onChange={(e) => setOnlySubscribed(e.target.checked)}
              className="w-5 h-5 rounded border-gray-300"
            />
            <span className="text-sm text-gray-700">Только пользователям с активной подпиской</span>
          </label>

          <button type="button"
            onClick={handleSend}
            disabled={sending || !message.trim()}
            className="w-full btn btn-primary py-3 disabled:opacity-50"
          >
            {sending ? (
              <span className="flex items-center gap-2">
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Отправка...
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <Send className="w-4 h-4" />
                Отправить всем
              </span>
            )}
          </button>
        </div>
      </div>

      <div className="card p-4 bg-yellow-50 border-yellow-200">
        <p className="text-sm text-yellow-700">
          <strong>Совет:</strong> Уведомления отправляются через бота.
          Используйте их для анонса новых мест, акций и важных новостей.
        </p>
      </div>
    </div>
  );
};

export default AdminPage;
