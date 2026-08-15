const API_BASE = (import.meta.env.VITE_API_BASE ?? '').trim().replace(/\/+$/, '');
export const AUTH_EXPIRED_EVENT = 'sunaar-auth-expired';

export function apiUrl(path: string) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE}${normalizedPath}`;
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(apiUrl(path), {
    ...options,
    credentials: options.credentials ?? 'include',
    signal: options.signal ?? AbortSignal.timeout(path === '/api/public/chat' ? 60_000 : 15_000),
    headers: {
      ...(options.body instanceof FormData ? {} : { 'content-type': 'application/json' }),
      ...options.headers
    }
  });

  if (!response.ok) {
    const isAuthProbe = path === '/api/auth/login' || path === '/api/auth/session';
    if (response.status === 401 && typeof window !== 'undefined' && !isAuthProbe) {
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    }
    const payload = await response.json().catch(() => ({ error: response.statusText })) as { error?: unknown } | null;
    throw new Error(
      typeof payload?.error === 'string' ? payload.error : response.statusText || 'Request failed'
    );
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
