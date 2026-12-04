import { enqueueMutation, loadSnapshot, saveSnapshot } from './offline-db';

const TOKEN_KEY = 'smart_pantry_token';
const HOUSEHOLD_KEY = 'smart_pantry_household';
const USER_KEY = 'smart_pantry_user';

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function getActiveHouseholdId(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(HOUSEHOLD_KEY);
}

export function setActiveHouseholdId(id: string) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(HOUSEHOLD_KEY, id);
}

export function setAuthSession(token: string, user: AuthUser, householdId?: string | null) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  if (householdId) {
    localStorage.setItem(HOUSEHOLD_KEY, householdId);
  }
  window.dispatchEvent(new Event('smart-pantry-auth-changed'));
}

export function clearAuthSession() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(HOUSEHOLD_KEY);
  window.dispatchEvent(new Event('smart-pantry-auth-changed'));
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit & { cacheKey?: string; queueIfOffline?: boolean } = {},
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const method = (options.method || 'GET').toUpperCase();
  const url = path.startsWith('/api') ? path : `/api${path}`;

  try {
    const res = await fetch(url, { ...options, headers });
    if (res.status === 401) {
      const isAuthEndpoint = url.includes('/auth/login') || url.includes('/auth/register');
      if (isAuthEndpoint) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(
          errBody?.message === 'Invalid credentials'
            ? 'Invalid email or password. Check your email or switch to Create Account.'
            : errBody?.message || 'Invalid email or password.',
        );
      }
      clearAuthSession();
      throw new Error('Session expired. Please sign in again.');
    }
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const msg = Array.isArray(errBody?.message)
        ? errBody.message.join(', ')
        : errBody?.message || `Request failed (${res.status})`;
      throw new Error(msg);
    }
    const data = (await res.json()) as T;
    if (method === 'GET' && options.cacheKey) {
      await saveSnapshot(options.cacheKey, data);
    }
    return data;
  } catch (err) {
    const isNetworkErr =
      typeof navigator !== 'undefined' &&
      (!navigator.onLine || (err instanceof TypeError && /fetch/i.test(err.message)));

    if (isNetworkErr && method === 'GET' && options.cacheKey) {
      const cached = await loadSnapshot<T>(options.cacheKey);
      if (cached !== null) return cached;
    }

    if (isNetworkErr && method !== 'GET' && options.queueIfOffline && typeof options.body === 'string') {
      await enqueueMutation({
        url,
        method,
        body: JSON.parse(options.body),
      });
      return { queuedOffline: true } as T;
    }

    throw err;
  }
}

export const UNITS = ['PIECE', 'G', 'GRAM', 'KG', 'ML', 'L', 'TBSP', 'TSP', 'PACK'] as const;
