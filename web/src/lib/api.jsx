// Klien API tunggal: sesi, header tenant, rotasi refresh token, dan format galat.
const KEY = 'arkela.session';

// Hanya untuk development; di produksi gateway mengenali tenant dari subdomain.
export const TENANT_SLUG = import.meta.env.VITE_TENANT_SLUG || 'demo';

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getSession() {
  const raw = localStorage.getItem(KEY) || sessionStorage.getItem(KEY);
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(session, remember) {
  clearSession();
  (remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(session));
}

export function clearSession() {
  localStorage.removeItem(KEY);
  sessionStorage.removeItem(KEY);
}

export const canUseBackOffice = (user) => Boolean(user?.roles?.some((r) => r === 'owner' || r === 'admin'));

// crypto.randomUUID hanya ada di HTTPS dan localhost; getRandomValues tersedia juga di alamat http biasa.
function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = Array.from(b, (n) => n.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

async function send(path, { method = 'GET', body, token, platform, idempotent } = {}) {
  const headers = {};
  // Konsol Platform tidak terikat tenant.
  const isPlatform = platform || path.startsWith('/platform') || getSession()?.user?.roles?.includes('super_admin');
  if (import.meta.env.DEV && !isPlatform) headers['X-Tenant-Slug'] = TENANT_SLUG;
  // FormData memasang Content-Type sendiri beserta pembatasnya.
  const upload = body instanceof FormData;
  if (body && !upload) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  if (idempotent) headers['Idempotency-Key'] = uuid();
  let res;
  try {
    res = await fetch(path, { method, headers, body: upload ? body : body && JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Tidak dapat terhubung ke server.');
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const error = new ApiError(res.status, data?.error?.code, data?.error?.message || 'Server tidak dapat dihubungi.');
    error.details = data?.error?.details;
    throw error;
  }
  return data;
}

let refreshing = null;

// Satu refresh untuk semua permintaan paralel: refresh token hanya boleh dipakai sekali.
function refreshSession() {
  refreshing ||= (async () => {
    const session = getSession();
    const remember = Boolean(localStorage.getItem(KEY));
    const next = await send('/api/v1/auth/refresh', { method: 'POST', body: { refresh_token: session.refresh_token } });
    saveSession(next, remember);
    return next;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export async function api(path, options = {}) {
  const token = getSession()?.access_token;
  try {
    return await send(path, { ...options, token });
  } catch (err) {
    if (err.status !== 401 || !token) throw err;
    try {
      const next = await refreshSession();
      return await send(path, { ...options, token: next.access_token });
    } catch (again) {
      if (again.status === 401) {
        clearSession();
        window.location.assign('/masuk');
      }
      throw again;
    }
  }
}

export const login = (body, platform) => send('/api/v1/auth/login', { method: 'POST', body, platform });
export const publicPost = (path, body) => send(path, { method: 'POST', body });

export async function logout() {
  const session = getSession();
  try {
    await api('/api/v1/auth/logout', { method: 'POST', body: { refresh_token: session?.refresh_token } });
  } catch {
    // Sesi lokal tetap dihapus walau server tidak terjangkau.
  }
  clearSession();
}
