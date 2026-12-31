import axios from 'axios';
import { governorateView } from '../utils/governorateView';

const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

export const BACKEND_BASE_URL = isLocal
  ? `http://${window.location.hostname}:3000`
  : `${window.location.protocol}//${window.location.hostname}`;

export const API_BASE_URL = `${BACKEND_BASE_URL}/api`;

const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || API_BASE_URL,
});

const ACCESS_TOKEN_KEY = 'admin_token';
const REFRESH_TOKEN_KEY = 'admin_refresh_token';

let refreshPromise: Promise<string> | null = null;

export function saveAdminTokens(tokens: { accessToken?: string; refreshToken?: string }) {
  if (tokens.accessToken) {
    localStorage.setItem(ACCESS_TOKEN_KEY, tokens.accessToken);
  }
  if (tokens.refreshToken) {
    localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
  }
}

export function clearAdminTokens() {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
}

export async function refreshAdminAccessToken() {
  const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
  if (!refreshToken) {
    throw new Error('Missing admin refresh token');
  }

  if (!refreshPromise) {
    refreshPromise = axios
      .post(`${process.env.REACT_APP_API_URL || API_BASE_URL}/auth/refresh`, { refreshToken })
      .then((response) => {
        saveAdminTokens(response.data || {});
        const nextToken = response.data?.accessToken;
        if (!nextToken) {
          throw new Error('Refresh response did not include an access token');
        }
        return nextToken;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(ACCESS_TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const selectedGov = governorateView || sessionStorage.getItem('selected_governorate_id');
  if (selectedGov) {
    config.headers['x-override-governorate-id'] = selectedGov;
  }
  if (governorateView) config.headers['x-governorate-view'] = 'true';
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const requestUrl = String(originalRequest?.url || '');

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !requestUrl.includes('/auth/login') &&
      !requestUrl.includes('/auth/refresh')
    ) {
      originalRequest._retry = true;
      try {
        const nextToken = await refreshAdminAccessToken();
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${nextToken}`;
        return api(originalRequest);
      } catch {
        return Promise.reject(error);
      }
    }

    return Promise.reject(error);
  },
);

// ─── Banners ───
export const bannersAPI = {
  getAll: () => api.get('/banners/admin'),
  create: (data: { title?: string; imageUrl: string; linkUrl?: string; governorateId?: string | null; governorateIds?: string[] | null; isActive?: boolean; orderIndex?: number }) =>
    api.post('/banners/admin', data),
  update: (id: string, data: any) => api.patch(`/banners/admin/${id}`, data),
  delete: (id: string) => api.delete(`/banners/admin/${id}`),
  updateInterval: (bannerAutoScrollInterval: number) => api.put('/banners/admin/interval', { bannerAutoScrollInterval }),
  uploadImage: (formData: FormData) => api.post('/banners/admin/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
};

export default api;


// ─── Auth ───
export const authAPI = {
  login: (phone: string, password: string) =>
    api.post('/auth/login', { phone, password, userType: 'admin' }),
  refresh: (refreshToken: string) =>
    api.post('/auth/refresh', { refreshToken }),
  updateProfile: (data: { name?: string; phone?: string; password?: string }) =>
    api.put('/auth/profile', data),
  getProfile: () =>
    api.get('/auth/profile'),
};

// ─── Governorates (المحافظات) ───
export const governoratesAPI = {
  getAll: () => api.get('/governorates'),
  getDashboardStats: () => api.get('/governorates/dashboard-stats'),
  create: (data: { name: string; code: string; lat: number; lng: number; supportPhone?: string }) => api.post('/governorates', data),
  getOne: (id: string) => api.get(`/governorates/${id}`),
  update: (id: string, data: any) => api.put(`/governorates/${id}`, data),
  exportBackup: (id: string) => api.get(`/governorates/${id}/export-backup`),
  delete: (id: string, passwordConfirm: string) => api.delete(`/governorates/${id}`, { data: { passwordConfirm } }),
  assignAdmin: (adminId: string, governorateId: string | null) =>
    api.put(`/governorates/assign-admin/${adminId}`, { governorateId }),
  migrateExisting: () => api.post('/governorates/migrate-existing'),
};

// ─── Staff / Dashboard Assistants ───
export const staffAPI = {
  getAll: () => api.get('/auth/staff'),
  create: (data: any) => api.post('/auth/staff', data),
  update: (id: string, data: any) => api.put(`/auth/staff/${id}`, data),
  delete: (id: string) => api.delete(`/auth/staff/${id}`),
};

// ─── Orders ───
export const ordersAPI = {
  getAll: () => api.get('/orders/admin'),
  getPage: (params: { page: number; status?: string; search?: string; date?: string }) => api.get('/orders/admin/page', { params }),
  getOne: (orderId: string) => api.get(`/orders/admin/${orderId}`),
  manuallyAssign: (orderId: string, driverId: string) =>
    api.post('/orders/admin/assign', { orderId, driverId }),
  transfer: (orderId: string, driverId: string) =>
    api.post('/orders/admin/transfer', { orderId, driverId }),
  cancelOrder: (orderId: string) =>
    api.post('/orders/admin/cancel', { orderId }),
};

// ─── Zones ───
export const zonesAPI = {
  getAll: (governorateId?: string) => api.get('/zones', { params: { governorateId } }),
  getActive: () => api.get('/zones/active'),
  create: (data: any) => api.post('/zones', data),
  update: (id: string, data: any) => api.put(`/zones/${id}`, data),
  delete: (id: string) => api.delete(`/zones/${id}`),
};

// ─── Restaurant Zones (مناطق المطاعم - مجرد اسم فقط) ───
export const restaurantZonesAPI = {
  getAll: (governorateId?: string) => api.get('/zones/restaurant-zones/all', { params: { governorateId } }),
  create: (name: string, governorateId?: string) => api.post('/zones/restaurant-zones', { name, governorateId }),
  update: (id: string, name: string) => api.put(`/zones/restaurant-zones/${id}`, { name }),
  delete: (id: string) => api.delete(`/zones/restaurant-zones/${id}`),
};

// ─── Drivers ───
export const driversAPI = {
  getAll: () => api.get('/drivers/admin'),
  getAvailable: (governorateId?: string, includeBusy = false) =>
    api.get('/drivers/admin/available', { params: { ...(governorateId ? { governorateId } : {}), ...(includeBusy ? { includeBusy: 'true' } : {}) } }),
  updateStatus: (id: string, status: string) =>
    api.patch(`/drivers/admin/${id}/status`, { status }),
  getDetails: (id: string) => api.get(`/drivers/admin/${id}/details`),
  update: (id: string, data: any) => api.patch(`/drivers/admin/${id}`, data),
  uploadPhoto: (id: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.patch(`/drivers/admin/${id}/photo`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  delete: (id: string) => api.delete(`/drivers/admin/${id}`),
};

// ─── Restaurants ───
export const restaurantsAPI = {
  getAll: () => api.get('/restaurants/admin'),
  getById: (id: string) => api.get(`/restaurants/admin/${id}`),
  getOrders: (id: string, params?: { from?: string; to?: string }) =>
    api.get(`/restaurants/admin/${id}/orders`, { params }),
  updateStatus: (id: string, status: string) =>
    api.patch(`/restaurants/admin/${id}/status`, { status }),
  reject: (id: string, reason: string) =>
    api.post(`/restaurants/admin/${id}/reject`, { reason }),
  create: (data: any) => api.post('/restaurants/admin', data),
  uploadLogo: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/restaurants/admin/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  activatePlan: (id: string, formData: FormData) =>
    api.post(`/restaurants/admin/${id}/activate-plan`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  update: (id: string, data: any) => api.put(`/restaurants/admin/${id}`, data),
  delete: (id: string) => api.delete(`/restaurants/admin/${id}`),
  getCustomZonePrices: (id: string) => api.get(`/restaurants/admin/${id}/custom-zone-prices`),
  upsertCustomZonePrice: (id: string, data: { deliveryZoneId: string; deliveryPrice: number; driverDeduction: number; isDriverDeductionOverridden?: boolean; isFreeDelivery?: boolean }) =>
    api.post(`/restaurants/admin/${id}/custom-zone-prices`, data),
  importCustomZonePrices: (id: string) => api.post(`/restaurants/admin/${id}/import-custom-zone-prices`),
};

// ─── Restaurant Zone Pricing (أسعار التوصيل الديناميكية) ───
export const restaurantZonePricingAPI = {
  /** جلب أسعار التوصيل لمنطقة انطلاق معينة */
  getByOriginZone: (restaurantZoneId: string) =>
    api.get(`/restaurants/admin/zone-pricing/${restaurantZoneId}`),
  /** إنشاء أو تحديث سعر توصيل */
  upsert: (data: {
    restaurantZoneId: string;
    deliveryZoneId: string;
    deliveryPrice: number;
    driverDeduction: number;
  }) => api.post('/restaurants/admin/zone-pricing', data),
  /** استيراد دفعة أسعار توصيل */
  importBulk: (data: {
    targetRestaurantZoneId: string;
    items: Array<{
      deliveryZoneId: string;
      deliveryPrice: number;
      driverDeduction: number;
    }>;
  }) => api.post('/restaurants/admin/zone-pricing/bulk', data),
  /** حذف سعر توصيل معين */
  delete: (restaurantZoneId: string, deliveryZoneId: string) =>
    api.delete(`/restaurants/admin/zone-pricing/${restaurantZoneId}/${deliveryZoneId}`),
};

// ─── Wallet ───
export const walletAPI = {
  getDriverWallets: () => api.get('/wallet/admin/drivers'),
  generateCodes: (value: number, count: number) =>
    api.post('/wallet/admin/codes', { value, count }),
  getAllCodes: () => api.get('/wallet/admin/codes'),
  rewardDriver: (driverId: string, amount: number, message: string, denomination?: number) =>
    api.post('/wallet/admin/reward', { driverId, amount, message, ...(denomination ? { denomination } : {}) }),
};

// ─── Reports ───
export const reportsAPI = {
  getSummary: (params: { from: string; to: string; groupBy?: string }) =>
    api.get('/reports/summary', { params }),
  getDrivers: (params: { from: string; to: string }) =>
    api.get('/reports/drivers', { params }),
  getRestaurants: (params: { from: string; to: string }) =>
    api.get('/reports/restaurants', { params }),
  getZones: (params: { from: string; to: string }) =>
    api.get('/reports/zones', { params }),
  getPlatformRevenue: (params?: { from?: string; to?: string; governorateId?: string }) =>
    api.get('/reports/platform-revenue', { params }),
};

// ─── Audit ───
export const auditAPI = {
  getAll: (params?: { action?: string; from?: string; to?: string }) =>
    api.get('/audit', { params }),
};

// ─── Settings ───
export const settingsAPI = {
  get: () => api.get('/settings'),
  update: (data: any) => api.put('/settings', data),
  updateContractImageRequirement: (required: boolean) => api.put('/settings/require-contract-image', { required }),
  updateRestaurantFees: (subscriptionFee: number, registrationFee: number) =>
    api.put('/settings/restaurant-fees', { subscriptionFee, registrationFee }),
  getPublic: () => api.get('/settings/public'),
  uploadImage: (formData: FormData) => api.post('/settings/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  }),
};

// ─── Notifications ───
export const notificationsAPI = {
  send: (data: {
    governorateIds?: string[];
    target: 'drivers' | 'restaurants' | 'zone_restaurants';
    ids?: string[];
    zoneId?: string;
    title: string;
    body: string;
    imageUrl?: string;
  }) => api.post('/notifications/send', data),
  getTemplates: () => api.post('/notifications/templates/get'),
  updateTemplates: (updates: Record<string, { title: string; body: string }>) =>
    api.post('/notifications/templates/update', updates),
  resetTemplates: (key?: string) => api.post('/notifications/templates/reset', { key }),
  uploadImage: (formData: FormData) => api.post('/notifications/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
};

// ─── Employees ───
export const employeesAPI = {
  getAll: () => api.get('/employees/admin'),
  create: (data: { name: string; phone: string; password: string }) =>
    api.post('/employees/admin', data),
  getById: (id: string) => api.get(`/employees/admin/${id}`),
  updateStatus: (id: string, status: string) =>
    api.patch(`/employees/admin/${id}/status`, { status }),
  getReport: (id: string, period: string) =>
    api.get(`/employees/admin/${id}/report`, { params: { period } }),
  getSummaryReport: (period: string) =>
    api.get('/employees/admin/reports/summary', { params: { period } }),
};

// ─── Support Chat ───
export const supportAPI = {
  getChats: () => api.get('/support/admin/chats'),
  getChatMessages: (driverId: string) => api.get(`/support/admin/chats/${driverId}/messages`),
  sendAdminMessage: (driverId: string, content: string) =>
    api.post(`/support/admin/chats/${driverId}/messages`, { content }),
  clearChat: (driverId: string) => api.delete(`/support/admin/chats/${driverId}`),
  uploadImage: (formData: FormData) => api.post('/support/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
};

// ─── App Version & APK Upload ───
export const appVersionAPI = {
  get: (appType: string) => api.get(`/app-version/${appType}`),
  update: (appType: string, data: {
    currentVersion: string;
    minRequiredVersion: string;
    downloadUrl: string;
    updateMessage?: string;
    forceUpdate: boolean;
  }) => api.put(`/app-version/${appType}`, data),
  uploadApk: (appType: string, formData: FormData, onProgress?: (pct: number) => void) =>
    api.post(`/app-version/upload/${appType}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100));
      },
    }),
  listFiles: (appType: string) => api.get(`/app-version/files/${appType}`),
  deleteFile: (appType: string, filename: string) => api.delete(`/app-version/files/${appType}/${filename}`),
};

// ─── Settlements (التسويات والمحاسبة لمشرفي المحافظات) ───
export const settlementsAPI = {
  getSupervisors: () => api.get('/settlements/supervisors'),
  getMyBalance: () => api.get('/settlements/my-balance'),
  settle: (data: { adminId: string; amountPaid: number; notes?: string }) =>
    api.post('/settlements/settle', data),
  collectRestaurantCash: (data: { restaurantId: string; amount: number; notes?: string }) =>
    api.post('/settlements/collect-restaurant-cash', data),
  getHistory: () => api.get('/settlements/history'),
};

export const settlementReportsAPI = {
  summary: (params: Record<string, string | number>) => api.get('/settlements/reports/summary', { params }),
  ledger: (params: Record<string, string | number>) => api.get('/settlements/reports/ledger', { params }),
  exportLedger: (params: Record<string, string | number>) => api.get('/settlements/reports/ledger.csv', { params, responseType: 'blob' }),
  archive: (params: Record<string, string | number>) => api.get('/settlements/reports/archive', { params }),
  exportArchive: (params: Record<string, string | number>) => api.get('/settlements/reports/archive.csv', { params, responseType: 'blob' }),
};
