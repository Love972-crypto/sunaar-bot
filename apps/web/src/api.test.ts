import { afterEach, describe, expect, it, vi } from 'vitest';

describe('api helper auth handling', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  function installBrowserStubs(response: Response) {
    const dispatchEvent = vi.fn();
    vi.stubGlobal('window', {
      location: {
        protocol: 'http:',
        hostname: 'localhost'
      },
      dispatchEvent
    });
    const fetchMock = vi.fn(async () => response);
    vi.stubGlobal('fetch', fetchMock);
    return { fetchMock, dispatchEvent };
  }

  it('does not expire the current UI when login credentials are rejected', async () => {
    const { fetchMock, dispatchEvent } = installBrowserStubs(
      new Response(JSON.stringify({ error: 'Invalid email or password' }), {
        status: 401,
        headers: { 'content-type': 'application/json' }
      })
    );
    const { api } = await import('./api');

    await expect(api('/api/auth/login', { method: 'POST', body: JSON.stringify({}) })).rejects.toThrow(
      'Invalid email or password'
    );

    expect(dispatchEvent).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/login',
      expect.objectContaining({ credentials: 'include' })
    );
  });

  it('emits an auth-expired event without reloading on protected-route 401 responses', async () => {
    const { dispatchEvent } = installBrowserStubs(
      new Response(JSON.stringify({ error: 'Session expired' }), {
        status: 401,
        headers: { 'content-type': 'application/json' }
      })
    );
    const { api } = await import('./api');

    await expect(api('/api/internal/leads')).rejects.toThrow('Session expired');

    expect(dispatchEvent).toHaveBeenCalledTimes(1);
    expect(dispatchEvent.mock.calls[0]?.[0]).toEqual(expect.objectContaining({ type: 'sunaar-auth-expired' }));
  });

  it('treats a rejected session probe as an anonymous initial state', async () => {
    const { dispatchEvent } = installBrowserStubs(
      new Response(JSON.stringify({ error: 'Authentication required' }), {
        status: 401,
        headers: { 'content-type': 'application/json' }
      })
    );
    const { api } = await import('./api');

    await expect(api('/api/auth/session')).rejects.toThrow('Authentication required');

    expect(dispatchEvent).not.toHaveBeenCalled();
  });

  it('uses an explicit cross-origin API base without a double slash', async () => {
    vi.stubEnv('VITE_API_BASE', 'https://api.sunaar.example/');
    const { fetchMock } = installBrowserStubs(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      })
    );
    const { api } = await import('./api');

    await api('api/public/bot-settings');

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.sunaar.example/api/public/bot-settings',
      expect.objectContaining({ credentials: 'include' })
    );
  });
});
