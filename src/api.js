const TOKEN_KEY = 'rappers_socials_token';

// Empty by default (same-origin web deploy). Set VITE_API_URL when packaging APK/AAB or splitting frontend/backend.
const ENV_API_BASE = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const IS_NATIVE_CAPACITOR =
  typeof window !== 'undefined' &&
  (window.Capacitor?.isNativePlatform?.() || window.location?.protocol === 'capacitor:');

export const API_BASE = ENV_API_BASE || (IS_NATIVE_CAPACITOR ? 'https://rapperssocials.prod.page' : '');

export function resolveApiUrl(path) {
  if (!path) return path;
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  if (!API_BASE) return path;
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

export function getWsUrl(token) {
  if (API_BASE) {
    try {
      const u = new URL(API_BASE);
      const proto = u.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${proto}//${u.host}/ws?token=${encodeURIComponent(token)}`;
    } catch {
      // fall through to same-origin
    }
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
}

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function api(path, options = {}) {
  const token = getStoredToken();
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const resp = await fetch(resolveApiUrl(path), {
    ...options,
    headers,
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const err = new Error(data.error || `Error HTTP ${resp.status}`);
    err.code = data.code || '';
    err.field = data.field || '';
    err.status = resp.status;
    throw err;
  }
  return data;
}
