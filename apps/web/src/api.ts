const DEFAULT_API_BASE =
  typeof window === 'undefined' ? 'http://127.0.0.1:4000' : `${window.location.protocol}//${window.location.hostname}:4000`;
const API_BASE = import.meta.env.VITE_API_BASE ?? DEFAULT_API_BASE;

export async function api<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { 'content-type': 'application/json' }),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({ error: response.statusText }));
    throw new Error(payload.error ?? 'Request failed');
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
