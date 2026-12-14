const API_BASE = import.meta.env.VITE_API_URL || '/api';

export class ApiError extends Error {
  constructor(message, status, code, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let csrfToken = null;
let csrfPromise = null;
let refreshPromise = null;

const NO_REFRESH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/google',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/verify-email',
];

export function qs(params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) {
      if (value.length) search.set(key, value.join(','));
    } else {
      search.set(key, String(value));
    }
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export async function ensureCsrf(force = false) {
  if (csrfToken && !force) return csrfToken;
  if (csrfPromise) return csrfPromise;
  csrfPromise = fetch(`${API_BASE}/auth/csrf${force ? `?_=${Date.now()}` : ''}`, {
    credentials: 'include',
  })
    .then(async (response) => {
      const data = await response.json().catch(() => ({}));
      csrfToken = data.csrfToken ?? null;
      return csrfToken;
    })
    .catch(() => null)
    .finally(() => {
      csrfPromise = null;
    });
  return csrfPromise;
}

async function tryRefresh() {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      await ensureCsrf();
      const response = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: csrfToken ? { 'x-csrf-token': csrfToken } : {},
      });
      return response.ok;
    } catch {
      return false;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

function parseError(payload, status) {
  const error = payload?.error ?? {};
  const message = Array.isArray(error.message)
    ? error.message.join(', ')
    : error.message ?? `Request failed with ${status}`;
  return new ApiError(message, status, error.code, error.details);
}

async function doFetch(path, { method = 'GET', body, headers = {}, signal, csrf = true } = {}) {
  const isMutation = !['GET', 'HEAD'].includes(method);
  if (isMutation && csrf) await ensureCsrf();
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    credentials: 'include',
    signal,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(isMutation && csrf && csrfToken ? { 'x-csrf-token': csrfToken } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  const contentType = response.headers.get('content-type') ?? '';
  const payload = text ? safeJson(text) : null;
  if (!response.ok) throw parseError(payload, response.status);
  if (text && /text\/html/i.test(contentType)) {
    throw new ApiError(
      'The API is not connected. Start the backend or enable the Netlify /api proxy.',
      502,
      'API_OFFLINE',
    );
  }
  return payload;
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function api(path, options = {}) {
  const { retry = true, ...rest } = options;
  try {
    return await doFetch(path, rest);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    const canRefresh =
      retry && error.status === 401 && !NO_REFRESH_PATHS.some((prefix) => path.startsWith(prefix));
    if (canRefresh) {
      const refreshed = await tryRefresh();
      if (refreshed) return api(path, { ...options, retry: false });
    }
    const isCsrf =
      error.status === 403 && /csrf/i.test(`${error.message} ${error.code ?? ''}`);
    if (retry && isCsrf) {
      csrfToken = null;
      await ensureCsrf(true);
      return api(path, { ...options, retry: false });
    }
    throw error;
  }
}

/* ---------------- auth ---------------- */
export const AuthApi = {
  me: () => api('/auth/me'),
  login: (email, password) => api('/auth/login', { method: 'POST', body: { email, password } }),
  register: (payload) => api('/auth/register', { method: 'POST', body: payload }),
  google: (idToken) => api('/auth/google', { method: 'POST', body: { idToken } }),
  logout: () => api('/auth/logout', { method: 'POST' }),
  forgotPassword: (email) =>
    api('/auth/forgot-password', { method: 'POST', body: { email } }),
  resetPassword: (token, password) =>
    api('/auth/reset-password', { method: 'POST', body: { token, password } }),
  verifyEmail: (token) => api('/auth/verify-email', { method: 'POST', body: { token } }),
  resendVerification: (email) =>
    api('/auth/resend-verification', { method: 'POST', body: { email } }),
};

/* ---------------- catalog ---------------- */
export const CatalogApi = {
  list: (params) => api(`/products${qs(params)}`),
  get: (slug) => api(`/products/${encodeURIComponent(slug)}`),
  categories: () => api('/categories'),
  suggestions: (q) => api(`/search/suggestions${qs({ q })}`),
  popular: () => api('/search/popular'),
};

export const ShippingApi = {
  quote: (payload) => api('/shipping/quote', { method: 'POST', body: payload }),
  estimate: (postalCode, country = 'US') =>
    api(`/shipping/estimate${qs({ postalCode, country })}`),
};

/* ---------------- cart ---------------- */
export const CartApi = {
  get: () => api('/cart'),
  add: (variantId, quantity = 1) =>
    api('/cart/items', { method: 'POST', body: { variantId, quantity } }),
  update: (itemId, quantity) =>
    api(`/cart/items/${itemId}`, { method: 'PATCH', body: { quantity } }),
  remove: (itemId) => api(`/cart/items/${itemId}`, { method: 'DELETE' }),
  applyCoupon: (code) => api('/cart/coupon', { method: 'POST', body: { code } }),
  removeCoupon: () => api('/cart/coupon', { method: 'DELETE' }),
  clear: () => api('/cart', { method: 'DELETE' }),
};

/* ---------------- checkout ---------------- */
export const CheckoutApi = {
  quote: (payload) => api('/checkout/quote', { method: 'POST', body: payload }),
  place: (payload) => api('/checkout/place', { method: 'POST', body: payload }),
  mockConfirm: (reference) =>
    api('/payments/mock/confirm', { method: 'POST', body: { reference } }),
  intent: (orderId, provider) =>
    api('/payments/intent', { method: 'POST', body: { orderId, provider } }),
};

/* ---------------- orders ---------------- */
export const OrdersApi = {
  mine: (params) => api(`/orders${qs(params)}`),
  get: (orderNumber) => api(`/orders/${encodeURIComponent(orderNumber)}`),
  track: (orderNumber, email) =>
    api(`/orders/${encodeURIComponent(orderNumber)}/track${qs({ email })}`),
  cancel: (orderNumber) => api(`/orders/${encodeURIComponent(orderNumber)}/cancel`, { method: 'POST' }),
  requestReturn: (orderNumber, payload) =>
    api(`/orders/${encodeURIComponent(orderNumber)}/return`, { method: 'POST', body: payload }),
};

/* ---------------- reviews / wishlist ---------------- */
export const ReviewsApi = {
  list: (productId, params) => api(`/products/${productId}/reviews${qs(params)}`),
  create: (productId, payload) =>
    api(`/products/${productId}/reviews`, { method: 'POST', body: payload }),
};

export const WishlistApi = {
  list: () => api('/wishlist'),
  ids: () => api('/wishlist/ids'),
  add: (productId) => api('/wishlist', { method: 'POST', body: { productId } }),
  remove: (productId) => api(`/wishlist/${productId}`, { method: 'DELETE' }),
};

/* ---------------- users ---------------- */
export const UsersApi = {
  me: () => api('/users/me'),
  update: (payload) => api('/users/me', { method: 'PATCH', body: payload }),
  addresses: () => api('/users/me/addresses'),
  addAddress: (payload) => api('/users/me/addresses', { method: 'POST', body: payload }),
  updateAddress: (id, payload) =>
    api(`/users/me/addresses/${id}`, { method: 'PATCH', body: payload }),
  deleteAddress: (id) => api(`/users/me/addresses/${id}`, { method: 'DELETE' }),
  exportData: () => api('/users/me/export'),
  deleteAccount: () => api('/users/me', { method: 'DELETE' }),
};

export const SupportApi = {
  create: (payload) => api('/support/tickets', { method: 'POST', body: payload }),
};

/* ---------------- admin ---------------- */
export const AdminApi = {
  overview: () => api('/admin/overview'),
  activity: (limit = 40) => api(`/admin/activity${qs({ limit })}`),
  queues: () => api('/admin/queues'),
  views: () => api('/admin/views'),
  saveView: (name, filters) => api(`/admin/views/${encodeURIComponent(name)}`, { method: 'PUT', body: filters }),
  analytics: (range = '30d') => api(`/admin/analytics/overview${qs({ range })}`),
  products: (params) => api(`/admin/products${qs(params)}`),
  product: (id) => api(`/admin/products/${id}`),
  createProduct: (payload) => api('/admin/products', { method: 'POST', body: payload }),
  updateProduct: (id, payload) => api(`/admin/products/${id}`, { method: 'PATCH', body: payload }),
  deleteProduct: (id) => api(`/admin/products/${id}`, { method: 'DELETE' }),
  bulkProducts: (payload) => api('/admin/products/bulk', { method: 'POST', body: payload }),
  undoBulk: (auditId) => api(`/admin/products/bulk/${auditId}/undo`, { method: 'POST' }),
  inventory: (params) => api(`/admin/inventory${qs(params)}`),
  inventoryAlerts: () => api('/admin/inventory/alerts'),
  adjustInventory: (variantId, payload) =>
    api(`/admin/inventory/${variantId}`, { method: 'PATCH', body: payload }),
  orders: (params) => api(`/admin/orders${qs(params)}`),
  order: (id) => api(`/admin/orders/${id}`),
  transitionOrder: (id, payload) =>
    api(`/admin/orders/${id}/status`, { method: 'PATCH', body: payload }),
  coupons: () => api('/admin/coupons'),
  createCoupon: (payload) => api('/admin/coupons', { method: 'POST', body: payload }),
  refunds: (status) => api(`/admin/refunds${qs({ status })}`),
  requestRefund: (orderId, payload) =>
    api(`/admin/orders/${orderId}/refunds`, { method: 'POST', body: payload }),
  approveRefund: (id) => api(`/admin/refunds/${id}/approve`, { method: 'POST' }),
  rejectRefund: (id, note) =>
    api(`/admin/refunds/${id}/reject`, { method: 'POST', body: { note } }),
  payments: (params) => api(`/admin/payments${qs(params)}`),
  reconcile: () => api('/admin/payments/reconcile'),
  support: (params) => api(`/admin/support${qs(params)}`),
  updateTicket: (id, payload) => api(`/admin/support/${id}`, { method: 'PATCH', body: payload }),
  reviews: (params) => api(`/admin/reviews${qs(params)}`),
  moderateReview: (id, status) =>
    api(`/admin/reviews/${id}`, { method: 'PATCH', body: { status } }),
  audit: (params) => api(`/admin/audit${qs(params)}`),
  media: () => api('/admin/media'),
};

export async function uploadMedia(file) {
  await ensureCsrf();
  const body = new FormData();
  body.append('file', file);
  const response = await fetch(`${API_BASE}/admin/media/upload`, {
    method: 'POST',
    credentials: 'include',
    headers: csrfToken ? { 'x-csrf-token': csrfToken } : {},
    body,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw parseError(payload, response.status);
  return payload;
}

export { API_BASE };
