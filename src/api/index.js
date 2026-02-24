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
export const getTiers = () => api.get('/payment/tiers');
export const getSubscriptionInfo = () => api.get('/payment/subscription-info');
export const createPayment = (provider = 'yookassa', tierId = null) => api.post('/payment/create', { provider, tier_id: tierId });
export const getPaymentStatus = (paymentId) => api.get(`/payment/status/${paymentId}`);

// Admin
export const getAdminStats = () => api.get('/stats/dashboard');
export const getAdminUsers = (params) => api.get('/admin/users', { params });
export const getAdminUser = (id) => api.get(`/admin/users/${id}`);
export const grantSubscription = (userId, days, tierId = null) => api.post(`/admin/users/${userId}/subscription`, { days, tier_id: tierId });
export const revokeSubscription = (userId) => api.delete(`/admin/users/${userId}/subscription`);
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
export const addLink = (placeId, data) => api.post(`/places/${placeId}/links`, data);
export const deleteLink = (linkId) => api.delete(`/places/links/${linkId}`);

// Admin - Users
export const getUserHistory = (id) => api.get(`/admin/users/${id}/history`);
export const setUserAdmin = (id, isAdmin) => api.post(`/admin/users/${id}/admin`, { isAdmin });
export const setUserModerator = (id, isModerator) => api.post(`/admin/users/${id}/moderator`, { isModerator });

// Admin - Notifications
export const sendNotification = (message, onlySubscribed) => api.post('/admin/notify', { message, onlySubscribed });

export default api;

// Admin - Media by URL (YouTube, etc.)
export const addMediaByUrl = (placeId, data) => api.post(`/places/${placeId}/media-url`, data);
