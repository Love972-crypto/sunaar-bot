import type { Server } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getSystemHealthMock = vi.hoisted(() => vi.fn());

vi.mock('../config.js', () => ({
  config: {
    WEB_ORIGIN: 'https://shop.sunaar.example',
    NODE_ENV: 'production',
    TRUST_PROXY_HOPS: 1,
    PUBLIC_RATE_LIMIT_PER_MINUTE: 30,
    PUBLIC_READ_RATE_LIMIT_PER_MINUTE: 300,
    WEBHOOK_RATE_LIMIT_PER_MINUTE: 3000,
    INTERNAL_RATE_LIMIT_PER_MINUTE: 120
  }
}));

vi.mock('../services/healthService.js', () => ({ getSystemHealth: getSystemHealthMock }));
vi.mock('../routes/authRoutes.js', emptyRouterModule);
vi.mock('../routes/publicRoutes.js', emptyRouterModule);
vi.mock('../routes/internalRoutes.js', emptyRouterModule);
vi.mock('../routes/channelRoutes.js', emptyRouterModule);
vi.mock('../routes/whatsappRoutes.js', emptyRouterModule);
vi.mock('../routes/metaRoutes.js', emptyRouterModule);

describe('application HTTP security', () => {
  beforeEach(() => {
    getSystemHealthMock.mockReset();
    getSystemHealthMock.mockResolvedValue({ ok: true, name: 'sunaar-bot-api' });
  });

  it('returns a stable 403 error for a disallowed browser origin', async () => {
    const { createApp } = await import('../app.js');
    const app = createApp();
    expect(app.get('trust proxy')).toBe(1);
    const server = await new Promise<Server>((resolve) => {
      const listening = app.listen(0, () => resolve(listening));
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not bind to a port.');
    try {
      const response = await fetch(`http://127.0.0.1:${address.port}/health`, {
        headers: { origin: 'https://attacker.example' }
      });
      const body = await response.json();

      expect(response.status).toBe(403);
      expect(body).toEqual({
        error: 'Browser origin is not allowed.',
        code: 'CORS_ORIGIN_DENIED',
        request_id: expect.any(String)
      });
      expect(response.headers.get('x-request-id')).toBe(body.request_id);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    }
  });

  it('keeps provider webhooks above the normal public rate limit', async () => {
    const { createApp } = await import('../app.js');
    const server = await listen(createApp());
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not bind to a port.');
    try {
      const statuses: number[] = [];
      for (let index = 0; index < 31; index += 1) {
        statuses.push((await fetch(`http://127.0.0.1:${address.port}/api/meta/webhook`)).status);
      }

      expect(statuses).not.toContain(429);
    } finally {
      await close(server);
    }
  });

  it('keeps read-only public website requests separate from chat and lead limits', async () => {
    const { createApp } = await import('../app.js');
    const server = await listen(createApp());
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not bind to a port.');
    try {
      const readStatuses: number[] = [];
      for (let index = 0; index < 31; index += 1) {
        readStatuses.push((await fetch(`http://127.0.0.1:${address.port}/api/public/site-context`)).status);
      }

      const writeStatuses: number[] = [];
      for (let index = 0; index < 31; index += 1) {
        writeStatuses.push((await fetch(`http://127.0.0.1:${address.port}/api/public/chat`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: '{}'
        })).status);
      }

      expect(readStatuses).not.toContain(429);
      expect(writeStatuses.at(-1)).toBe(429);
    } finally {
      await close(server);
    }
  });

  it('does not mount simulated channel injection in production', async () => {
    process.env.SUNAAR_ENABLE_SIMULATED_CHANNELS = '1';
    const { createApp } = await import('../app.js');
    const server = await listen(createApp());
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not bind to a port.');
    try {
      const response = await fetch(`http://127.0.0.1:${address.port}/api/simulated-channels/messages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          source_channel: 'instagram',
          text: 'price?',
          external_thread_id: 'attacker-thread'
        })
      });

      expect(response.status).toBe(404);
    } finally {
      delete process.env.SUNAAR_ENABLE_SIMULATED_CHANNELS;
      await close(server);
    }
  });

  it('returns minimal public readiness data and a 503 when dependencies are unhealthy', async () => {
    getSystemHealthMock.mockResolvedValueOnce({
      ok: false,
      name: 'sunaar-bot-api',
      embedding: { provider: 'transformers', model: 'private-model-name' },
      database: { status: 'failed' }
    });
    const { createApp } = await import('../app.js');
    const server = await listen(createApp());
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not bind to a port.');
    try {
      const response = await fetch(`http://127.0.0.1:${address.port}/health/ready`);
      const body = await response.json();

      expect(response.status).toBe(503);
      expect(body).toEqual({ ok: false, name: 'sunaar-bot-api', status: 'not_ready' });
      expect(JSON.stringify(body)).not.toContain('private-model-name');
      expect(JSON.stringify(body)).not.toContain('embedding');
    } finally {
      await close(server);
    }
  });

  it('keeps liveness independent from expensive dependency diagnostics', async () => {
    const { createApp } = await import('../app.js');
    const server = await listen(createApp());
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not bind to a port.');
    try {
      const response = await fetch(`http://127.0.0.1:${address.port}/health/live`);

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ ok: true, name: 'sunaar-bot-api', status: 'alive' });
      expect(getSystemHealthMock).not.toHaveBeenCalled();
    } finally {
      await close(server);
    }
  });

  it('preserves a safe caller request id for response correlation', async () => {
    const { createApp } = await import('../app.js');
    const server = await listen(createApp());
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not bind to a port.');
    try {
      const response = await fetch(`http://127.0.0.1:${address.port}/missing`, {
        headers: { 'x-request-id': 'proxy-trace-123' }
      });
      const body = await response.json();

      expect(response.status).toBe(404);
      expect(response.headers.get('x-request-id')).toBe('proxy-trace-123');
      expect(body.request_id).toBe('proxy-trace-123');
    } finally {
      await close(server);
    }
  });

  it('logs production server errors without request bodies', async () => {
    getSystemHealthMock.mockRejectedValueOnce(new Error('database connection failed'));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { createApp } = await import('../app.js');
    const server = await listen(createApp());
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not bind to a port.');
    try {
      const response = await fetch(`http://127.0.0.1:${address.port}/health/ready`, {
        headers: { 'x-request-id': 'health-failure-123' }
      });
      const body = await response.json();
      const log = String(errorSpy.mock.calls[0]?.[0] ?? '');

      expect(response.status).toBe(500);
      expect(body.request_id).toBe('health-failure-123');
      expect(log).toContain('health-failure-123');
      expect(log).toContain('database connection failed');
      expect(log).not.toContain('authorization');
    } finally {
      errorSpy.mockRestore();
      await close(server);
    }
  });
});

function listen(app: ReturnType<typeof import('../app.js')['createApp']>) {
  return new Promise<Server>((resolve) => {
    const server = app.listen(0, () => resolve(server));
  });
}

function close(server: Server) {
  return new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
}

async function emptyRouterModule() {
  const { Router } = await import('express');
  return { default: Router() };
}
