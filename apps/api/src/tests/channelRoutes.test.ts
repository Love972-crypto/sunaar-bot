import express from 'express';
import { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const handleSimulatedChannelMessageMock = vi.hoisted(() => vi.fn());

vi.mock('../services/channelIngressService.js', () => ({
  handleSimulatedChannelMessage: handleSimulatedChannelMessageMock
}));

describe('simulated channel routes', () => {
  beforeEach(() => {
    process.env.SUNAAR_ENABLE_SIMULATED_CHANNELS = '1';
    handleSimulatedChannelMessageMock.mockReset();
    handleSimulatedChannelMessageMock.mockResolvedValue({
      source_channel: 'instagram',
      external_thread_id: 'ig-thread-1',
      outbound_mode: 'simulated',
      reply: { answer: 'ok' }
    });
  });

  afterEach(() => {
    delete process.env.SUNAAR_ENABLE_SIMULATED_CHANNELS;
  });

  async function testServer(withErrorHandler = false) {
    const { default: channelRoutes } = await import('../routes/channelRoutes.js');
    const app = express();
    app.use(express.json());
    app.use('/api/simulated-channels', channelRoutes);
    if (withErrorHandler) {
      const { errorHandler } = await import('../utils/errors.js');
      app.use(errorHandler);
    }
    const server = await new Promise<Server>((resolve) => {
      const listening = app.listen(0, () => resolve(listening));
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not bind to a port.');
    return {
      url: `http://127.0.0.1:${address.port}`,
      close: () => new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())))
    };
  }

  it('keeps simulated message injection unavailable without explicit opt-in', async () => {
    delete process.env.SUNAAR_ENABLE_SIMULATED_CHANNELS;
    const server = await testServer(true);
    try {
      const response = await fetch(`${server.url}/api/simulated-channels/messages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          source_channel: 'instagram',
          text: 'price?',
          external_thread_id: 'ig-thread-1'
        })
      });

      expect(response.status).toBe(404);
      expect(handleSimulatedChannelMessageMock).not.toHaveBeenCalled();
    } finally {
      await server.close();
    }
  });

  it('accepts a simulated Instagram message', async () => {
    const server = await testServer();
    try {
      const response = await fetch(`${server.url}/api/simulated-channels/messages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
        source_channel: 'instagram',
        text: 'price?',
        external_thread_id: 'ig-thread-1',
        external_message_id: 'ig-msg-1',
        external_sender_id: 'customer-1'
      })
      });
      const body = await response.json();

      expect(response.status).toBe(202);
      expect(handleSimulatedChannelMessageMock).toHaveBeenCalledWith({
        source_channel: 'instagram',
        text: 'price?',
        external_thread_id: 'ig-thread-1',
        external_message_id: 'ig-msg-1',
        external_sender_id: 'customer-1'
      });
      expect(body).toMatchObject({
        source_channel: 'instagram',
        external_thread_id: 'ig-thread-1',
        outbound_mode: 'simulated',
        reply: { answer: 'ok' }
      });
    } finally {
      await server.close();
    }
  });

  it('rejects unsupported channel names before service execution', async () => {
    const server = await testServer();
    try {
      const response = await fetch(`${server.url}/api/simulated-channels/messages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
        source_channel: 'telegram',
        text: 'price?',
        external_thread_id: 'thread-1'
      })
      });

      expect(response.status).toBe(500);
      expect(handleSimulatedChannelMessageMock).not.toHaveBeenCalled();
    } finally {
      await server.close();
    }
  });

  it('rejects whitespace-only channel text before service execution', async () => {
    const server = await testServer();
    try {
      const response = await fetch(`${server.url}/api/simulated-channels/messages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
        source_channel: 'whatsapp',
        text: '   ',
        external_thread_id: 'thread-1'
      })
      });

      expect(response.status).toBe(500);
      expect(handleSimulatedChannelMessageMock).not.toHaveBeenCalled();
    } finally {
      await server.close();
    }
  });

  it('blocks simulated channel routes when the route is loaded in production mode', async () => {
    process.env.SUNAAR_ENABLE_SIMULATED_CHANNELS = '1';
    vi.resetModules();
    vi.doMock('../config.js', () => ({
      config: { NODE_ENV: 'production' }
    }));
    try {
      const { default: channelRoutes } = await import('../routes/channelRoutes.js');
      const { errorHandler } = await import('../utils/errors.js');
      const app = express();
      app.use(express.json());
      app.use('/api/simulated-channels', channelRoutes);
      app.use(errorHandler);
      const server = await new Promise<Server>((resolve) => {
        const listening = app.listen(0, () => resolve(listening));
      });
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Test server did not bind to a port.');
      try {
        const response = await fetch(`http://127.0.0.1:${address.port}/api/simulated-channels/messages`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            source_channel: 'instagram',
            text: 'price?',
            external_thread_id: 'thread-1'
          })
        });

        expect(response.status).toBe(404);
        expect(handleSimulatedChannelMessageMock).not.toHaveBeenCalled();
      } finally {
        await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
      }
    } finally {
      vi.doUnmock('../config.js');
      vi.resetModules();
    }
  });
});
