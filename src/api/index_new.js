import axios from 'axios';
const API_BASE = '/api';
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
  timeout: 30000, // 30 секунд для обычных запросов
  headers: {
    'Content-Type': 'application/json',
  },
});
// Add init data to all requests
api.interceptors.request.use((config) => {
  const initData = getInitData();
  if (initData) {
    config.headers['X-Telegram-Init-Data'] = initData;
  }
  return config;
});
// Auth
export const getMe = () => api.get('/auth/me');
// Countries
export const getCountries = () => api.get('/countries');
export const getCountry = (id) => api.get(`/countries/${id}`);
// Cities
export const getCitiesByCountry = (countryId) => api.get(`/cities/country/${countryId}`);
export const getCity = (id) => api.get(`/cities/${id}`);
// Categories
export const getCategories = () => api.get('/categories');
// Places
export const getPlacesByCity = (cityId, categoryId) => {
  const params = categoryId ? `?category_id=${categoryId}` : '';
  return api.get(`/places/city/${cityId}${params}`);
};
export const getPlace = (id) => api.get(`/places/${id}`);
export const searchPlaces = (query, cityId, countryId) => {
  const params = new URLSearchParams({ q: query });
  if (cityId) params.append('city_id', cityId);
  if (countryId) params.append('country_id', countryId);
  return api.get(`/places/search/query?${params}`);
};
export const toggleFavorite = (id) => api.post(`/places/${id}/favorite`);
export const getFavorites = () => api.get('/places/user/favorites');
// Payments
export const getSubscriptionInfo = () => api.get('/payment/subscription-info');
export const getTiers = () => api.get('/payment/tiers');
export const createPayment = (provider = 'yookassa', tierId = null) =>
  api.post('/payment/create', { provider, tierId });
export const getPaymentStatus = (paymentId) => api.get(`/payment/status/${paymentId}`);
// Admin
export const getAdminStats = () => api.get('/stats/dashboard');
export const getAdminUsers = (params) => api.get('/admin/users', { params });
export const getAdminUser = (id) => api.get(`/admin/users/${id}`);
export const grantSubscription = (userId, days, tierId) => api.post(`/admin/users/${userId}/subscription`, { days, tierId });
export const revokeSubscription = (userId) => api.delete(`/admin/users/${userId}/subscription`);
export const getAdminContent = () => api.get('/admin/content');
export const getAdminTiers = () => api.get('/admin/tiers');
// Admin CRUD - Countries
export const createCountry = (data) => api.post('/countries', data);
export const updateCountry = (id, data) => api.put(`/countries/${id}`, data);
export const deleteCountry = (id) => api.delete(`/countries/${id}`);
export const reorderCountries = (items) => api.put('/admin/reorder/countries', { items });
// Admin CRUD - Cities
export const createCity = (data) => api.post('/cities', data);
export const updateCity = (id, data) => api.put(`/cities/${id}`, data);
export const deleteCity = (id) => api.delete(`/cities/${id}`);
export const reorderCities = (items) => api.put('/admin/reorder/cities', { items });
// Admin CRUD - Categories
export const createCategory = (data) => api.post('/admin/categories', data);
export const updateCategory = (id, data) => api.put(`/admin/categories/${id}`, data);
export const deleteCategory = (id) => api.delete(`/admin/categories/${id}`);
// Admin CRUD - Places
export const createPlace = (data) => api.post('/places', data);
export const updatePlace = (id, data) => api.put(`/places/${id}`, data);
export const deletePlace = (id) => api.delete(`/places/${id}`);
export const reorderPlaces = (items) => api.put('/admin/reorder/places', { items });
export const reorderCategories = (items) => api.put("/admin/reorder/categories", { items });
export const getAdminPlace = (id) => api.get(`/admin/place/${id}`);
export const getAdminPlaces = (cityId) => api.get(`/admin/places/${cityId}`);
// Admin - Media
export const uploadMedia = (placeId, formData) => api.post(`/places/${placeId}/media`, formData, {
  headers: { 'Content-Type': 'multipart/form-data' },
  timeout: 120000, // 2 минуты для загрузки файлов
});
export const deleteMedia = (mediaId) => api.delete(`/places/media/${mediaId}`);
export const uploadCover = (placeId, formData) => api.post(`/places/${placeId}/cover`, formData, {
  headers: { "Content-Type": "multipart/form-data" },
  timeout: 120000, // 2 минуты для загрузки файлов
});
export const addMediaUrl = (placeId, data) => api.post(`/places/${placeId}/media-url`, data);
export const addLink = (placeId, data) => api.post(`/places/${placeId}/links`, data);
export const deleteLink = (linkId) => api.delete(`/places/links/${linkId}`);
// Admin - Users
export const getUserHistory = (id) => api.get(`/admin/users/${id}/history`);
export const setUserAdmin = (id, isAdmin) => api.post(`/admin/users/${id}/admin`, { isAdmin });
export const setUserModerator = (id, isModerator) => api.post(`/admin/users/${id}/moderator`, { isModerator });
// Admin - Notifications
export const sendNotification = (message, onlySubscribed) => api.post('/admin/notify', { message, onlySubscribed });
export default api;

// Admin - Country/City Cover uploads
export const uploadCountryCover = (countryId, formData) => api.post(`/countries/${countryId}/cover`, formData, {
  headers: { 'Content-Type': 'multipart/form-data' },
  timeout: 120000, // 2 минуты для загрузки файлов
});
export const uploadCityCover = (cityId, formData) => api.post(`/cities/${cityId}/cover`, formData, {
  headers: { 'Content-Type': 'multipart/form-data' },
  timeout: 120000, // 2 минуты для загрузки файлов
});
