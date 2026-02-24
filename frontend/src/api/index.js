import axios from 'axios';

const API_BASE = '/api';

// Get auth token from URL and store in sessionStorage
const getAuthToken = () => {
  const params = new URLSearchParams(window.location.search);
  const token = params.get('auth');
  if (token) {
    sessionStorage.setItem('auth_token', token);
    return token;
  }
  return sessionStorage.getItem('auth_token') || '';
};

// Get Telegram WebApp data
const getInitData = () => {
  if (window.Telegram?.WebApp?.initData) {
    return window.Telegram.WebApp.initData;
  }
  return '';
};

// Create axios instance
const api = axios.create({
  baseURL: API_BASE,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add auth and cache-busting to all requests
api.interceptors.request.use((config) => {
  const initData = getInitData();
  const authToken = getAuthToken();

  if (initData) {
    config.headers['X-Telegram-Init-Data'] = initData;
  }
  if (authToken) {
    config.headers['X-Auth-Token'] = authToken;
  }

  // No cache headers
  config.headers['Cache-Control'] = 'no-cache, no-store, must-revalidate';
  config.headers['Pragma'] = 'no-cache';
  // Add timestamp to prevent caching
  config.params = { ...config.params, _t: Date.now() };
  return config;
});

// Flag to prevent multiple simultaneous re-auth attempts
let isReAuthenticating = false;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response && (error.response.status === 401 || error.response.status === 403)) {
      // Clear stored token from correct storage
      sessionStorage.removeItem('auth_token');

      // Try to silently retry the request with fresh initData (no reload)
      if (!isReAuthenticating && window.Telegram?.WebApp?.initData) {
        isReAuthenticating = true;
        try {
          const config = error.config;
          // Update initData header for retry
          config.headers['X-Telegram-Init-Data'] = window.Telegram.WebApp.initData;
          delete config.headers['X-Auth-Token'];
          // Prevent infinite retry loop
          if (!config._retry) {
            config._retry = true;
            const result = await api.request(config);
            isReAuthenticating = false;
            return result;
          }
        } catch (retryError) {
          isReAuthenticating = false;
          return Promise.reject(retryError);
        }
        isReAuthenticating = false;
      }
    }
    return Promise.reject(error);
  }
);

// Auth
export const getMe = () => api.get('/auth/me');

// Countries
export const getCountries = () => api.get('/countries');
export const getCountry = (id) => api.get(`/countries/${id}`);

// Cities
export const getCitiesByCountry = (countryId) => api.get(`/cities/country/${countryId}`);
export const getCity = (id, districtId) => api.get(`/cities/${id}`, { params: districtId ? { district_id: districtId } : {} });

// Categories
export const getCategories = () => api.get('/categories');

// Places
export const getPlacesByCity = (cityId, categoryId, district) => {
  const params = new URLSearchParams();
  if (categoryId) params.append('category_id', categoryId);
  if (district) params.append('district', district);
  const queryString = params.toString();
  return api.get(`/places/city/${cityId}${queryString ? '?' + queryString : ''}`);
};
export const getPlace = (id) => api.get(`/places/${id}`);
export const searchPlaces = (query, cityId, countryId, signal) => {
  const params = new URLSearchParams({ q: query });
  if (cityId) params.append('city_id', cityId);
  if (countryId) params.append('country_id', countryId);
  return api.get(`/places/search/query?${params}`, signal ? { signal } : {});
};
export const toggleFavorite = (id) => api.post(`/places/${id}/favorite`);
export const getFavorites = () => api.get('/places/user/favorites');

// Payments
export const getTiers = (telegramId) => api.get('/payment/tiers' + (telegramId ? '?telegram_id=' + telegramId : ''));
export const getSubscriptionInfo = () => api.get('/payment/subscription-info');
export const createPayment = (provider = 'yookassa', tierId = null) => api.post('/payment/create', { provider, tier_id: tierId });
export const getPaymentStatus = (paymentId) => api.get(`/payment/status/${paymentId}`);

// Admin
export const getAdminStats = (period = 'all') => api.get('/stats/dashboard', { params: { period } });
export const getAdminUsers = (params) => api.get('/admin/users', { params });
export const getAdminUser = (id) => api.get(`/admin/users/${id}`);
export const grantSubscription = (userId, tierId) => api.post(`/admin/users/${userId}/subscription`, { tier_id: tierId });
export const revokeSubscription = (userId) => api.delete(`/admin/users/${userId}/subscription`);
export const deleteUser = (userId) => api.delete(`/admin/users/${userId}`);
export const getAdminContent = () => api.get('/admin/content');

// Admin CRUD - Countries
export const createCountry = (data) => api.post('/countries', data);
export const updateCountry = (id, data) => api.put(`/countries/${id}`, data);
export const deleteCountry = (id) => api.delete(`/countries/${id}`);
export const reorderCountries = (items) => api.post('/countries/reorder', { items });
export const uploadCountryCover = (id, formData) => api.post(`/countries/${id}/cover`, formData, {
  headers: { 'Content-Type': 'multipart/form-data' },
});
export const getCountryMedia = (id) => api.get(`/countries/${id}/media`);
export const uploadCountryMedia = (id, formData) => api.post(`/countries/${id}/media`, formData, {
  headers: { 'Content-Type': 'multipart/form-data' },
});
export const deleteCountryMedia = (mediaId) => api.delete(`/countries/media/${mediaId}`);

// Admin CRUD - Cities
export const createCity = (data) => api.post('/cities', data);
export const updateCity = (id, data) => api.put(`/cities/${id}`, data);
export const deleteCity = (id) => api.delete(`/cities/${id}`);
export const reorderCities = (items) => api.post('/cities/reorder', { items });
export const uploadCityCover = (id, formData) => api.post(`/cities/${id}/cover`, formData, {
  headers: { 'Content-Type': 'multipart/form-data' },
});
export const getCityMedia = (id) => api.get(`/cities/${id}/media`);
export const uploadCityMedia = (id, formData) => api.post(`/cities/${id}/media`, formData, {
  headers: { 'Content-Type': 'multipart/form-data' },
});
export const deleteCityMedia = (mediaId) => api.delete(`/cities/media/${mediaId}`);
export const uploadPlaceCover = (id, formData) => api.post(`/places/${id}/cover`, formData, {
  headers: { 'Content-Type': 'multipart/form-data' },
});

// Admin CRUD - Categories
export const createCategory = (data) => api.post('/admin/categories', data);
export const updateCategory = (id, data) => api.put(`/admin/categories/${id}`, data);
export const deleteCategory = (id) => api.delete(`/admin/categories/${id}`);
export const reorderCategories = (items) => api.post('/categories/reorder', { items });

// Admin CRUD - Places
export const createPlace = (data) => api.post('/places', data);
export const updatePlace = (id, data) => api.put(`/places/${id}`, data);
export const deletePlace = (id) => api.delete(`/places/${id}`);
export const reorderPlaces = (items) => api.post('/places/reorder', { items });
export const getAdminPlace = (id) => api.get(`/admin/place/${id}`);
export const getAdminPlaces = (cityId) => api.get(`/admin/places/${cityId}`);

// Admin - Media
export const uploadMedia = (placeId, formData) => api.post(`/places/${placeId}/media`, formData, {
  headers: { 'Content-Type': 'multipart/form-data' },
});
export const deleteMedia = (mediaId) => api.delete(`/places/media/${mediaId}`);
export const reorderPlaceMedia = (placeId, items) => api.post(`/places/${placeId}/media/reorder`, { items });
export const addLink = (placeId, data) => api.post(`/places/${placeId}/links`, data);
export const deleteLink = (linkId) => api.delete(`/places/links/${linkId}`);

// Admin - Users
export const getUserHistory = (id) => api.get(`/admin/users/${id}/history`);
export const setUserAdmin = (id, isAdmin) => api.post(`/admin/users/${id}/admin`, { isAdmin });
export const setUserModerator = (id, isModerator) => api.post(`/admin/users/${id}/moderator`, { isModerator });

// Admin - Notifications
export const sendNotification = (message, onlySubscribed) => api.post('/admin/notify', { message, onlySubscribed });
export const getAdminNotifications = () => api.get('/notifications/admin/list');
export const createNotification = (data) => api.post('/notifications/admin/create', data);
export const updateNotification = (id, data) => api.put(`/notifications/admin/${id}`, data);
export const deleteNotification = (id) => api.delete(`/notifications/admin/${id}`);
export const sendPushNotification = (data) => api.post('/notifications/admin/push', data);
export const getPushHistory = () => api.get('/notifications/admin/push-history');

// Notifications (User)
export const getNotifications = () => api.get('/notifications');
export const getUnreadCount = () => api.get('/notifications/unread-count');
export const markAsRead = (id) => api.post(`/notifications/${id}/read`);
export const markAllAsRead = () => api.post('/notifications/read-all');

// Admin - Export
export const exportUsers = () => api.get('/admin/export/users', { responseType: 'blob' });
export const exportPayments = () => api.get('/admin/export/payments', { responseType: 'blob' });

export default api;

// Admin - Media by URL (YouTube, etc.)
export const addMediaByUrl = (placeId, data) => api.post(`/places/${placeId}/media-url`, data);

// Admin - Auto-notification settings
export const getNotificationSettings = () => api.get('/notifications/admin/settings');
export const updateNotificationSettings = (settings) => api.put('/notifications/admin/settings', settings);

// Districts
export const getDistricts = (cityId) => api.get(`/cities/${cityId}/districts`);
export const createDistrict = (cityId, data) => api.post(`/cities/${cityId}/districts`, data);
export const updateDistrict = (id, data) => api.put(`/cities/districts/${id}`, data);
export const deleteDistrict = (id) => api.delete(`/cities/districts/${id}`);
export const reorderDistricts = (cityId, items) => api.post(`/cities/${cityId}/districts/reorder`, { items });

// Import
export const previewImport = (formData) => api.post('/import/preview', formData, {
  headers: { 'Content-Type': 'multipart/form-data' },
});
export const executeImport = (formData) => api.post('/import/execute', formData, {
  headers: { 'Content-Type': 'multipart/form-data' },
});
export const downloadImportTemplate = () => api.get('/import/template', { responseType: 'blob' });

// Support API
export const getSupportTickets = () => api.get('/support/tickets');
export const createSupportTicket = (subject, message) => api.post('/support/tickets', { subject, message });
export const getSupportTicket = (id) => api.get(`/support/tickets/${id}`);
export const sendSupportMessage = (id, message) => api.post(`/support/tickets/${id}/messages`, { message });
export const closeSupportTicket = (id) => api.post(`/support/tickets/${id}/close`);
export const getAdminTickets = (status) => api.get('/support/admin/tickets', { params: { status } });

// Support unread counts
export const getSupportUnreadCount = () => api.get('/support/unread-count');
export const getAdminSupportUnreadCount = () => api.get('/support/admin/unread-count');

