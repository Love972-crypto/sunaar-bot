import express from 'express';
import { Server } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const handleWhatsAppWebhookPayloadMock = vi.hoisted(() => vi.fn());
const verifyWhatsAppSignatureMock = vi.hoisted(() => vi.fn());

vi.mock('../config.js', () => ({
  config: {
    NODE_ENV: 'test',
    WHATSAPP_VERIFY_TOKEN: 'verify-token',
    WHATSAPP_APP_SECRET: 'app-secret'
  }
}));

vi.mock('../services/whatsappWebhookService.js', () => ({
  handleWhatsAppWebhookPayload: handleWhatsAppWebhookPayloadMock,
  verifyWhatsAppSignature: verifyWhatsAppSignatureMock
}));

describe('WhatsApp webhook routes', () => {
  beforeEach(() => {
    handleWhatsAppWebhookPayloadMock.mockReset();
    verifyWhatsAppSignatureMock.mockReset();
    verifyWhatsAppSignatureMock.mockReturnValue(true);
    handleWhatsAppWebhookPayloadMock.mockResolvedValue({ processed: 1, ignored: 0, results: [] });
  });

  async function testServer() {
    const { default: whatsappRoutes } = await import('../routes/whatsappRoutes.js');
    const { errorHandler } = await import('../utils/errors.js');
    const app = express();
    app.use(
      express.json({
        verify(req, _res, buffer) {
          (req as any).rawBody = buffer.toString('utf8');
        }
      })
    );
    app.use('/api/whatsapp', whatsappRoutes);
    app.use(errorHandler);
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

  it('verifies WhatsApp webhook setup with the configured token', async () => {
    const server = await testServer();
    try {
      const response = await fetch(
        `${server.url}/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=verify-token&hub.challenge=abc123`
      );

      expect(response.status).toBe(200);
      expect(await response.text()).toBe('abc123');
    } finally {
      await server.close();
    }
  });

  it('rejects webhook setup with the wrong token', async () => {
    const server = await testServer();
    try {
      const response = await fetch(
        `${server.url}/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=abc123`
      );
      const body = await response.json();

      expect(response.status).toBe(403);
      expect(body.code).toBe('WHATSAPP_VERIFY_FAILED');
    } finally {
      await server.close();
    }
  });

  it('validates POST signatures and processes the webhook payload', async () => {
    const server = await testServer();
    const payload = { entry: [{ changes: [{ value: { messages: [] } }] }] };
    try {
      const response = await fetch(`${server.url}/api/whatsapp/webhook`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-hub-signature-256': 'sha256=test'
        },
        body: JSON.stringify(payload)
      });
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(verifyWhatsAppSignatureMock).toHaveBeenCalledWith(JSON.stringify(payload), 'sha256=test');
      expect(handleWhatsAppWebhookPayloadMock).toHaveBeenCalledWith(payload, {
        providerEvidence: {
          provenance: 'provider_webhook',
          signatureVerified: true,
          payloadSha256: expect.stringMatching(/^[a-f0-9]{64}$/)
        }
      });
      expect(body).toEqual({ processed: 1, ignored: 0, results: [] });
    } finally {
      await server.close();
    }
  });
});
