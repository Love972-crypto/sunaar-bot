import express from 'express';
import { Server } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const handleMetaWebhookPayloadMock = vi.hoisted(() => vi.fn());
const verifyMetaSignatureMock = vi.hoisted(() => vi.fn());

vi.mock('../config.js', () => ({
  config: {
    NODE_ENV: 'test',
    META_VERIFY_TOKEN: 'meta-token',
    META_APP_SECRET: 'app-secret'
  }
}));

vi.mock('../services/metaWebhookService.js', () => ({
  handleMetaWebhookPayload: handleMetaWebhookPayloadMock,
  verifyMetaSignature: verifyMetaSignatureMock
}));

describe('Meta webhook routes', () => {
  beforeEach(() => {
    handleMetaWebhookPayloadMock.mockReset();
    verifyMetaSignatureMock.mockReset();
    verifyMetaSignatureMock.mockReturnValue(true);
    handleMetaWebhookPayloadMock.mockResolvedValue({ processed: 1, ignored: 0, results: [] });
  });

  async function testServer() {
    const { default: metaRoutes } = await import('../routes/metaRoutes.js');
    const { errorHandler } = await import('../utils/errors.js');
    const app = express();
    app.use(
      express.json({
        verify(req, _res, buffer) {
          (req as any).rawBody = buffer.toString('utf8');
        }
      })
    );
    app.use('/api/meta', metaRoutes);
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

  it('verifies Meta webhook setup with the configured token', async () => {
    const server = await testServer();
    try {
      const response = await fetch(
        `${server.url}/api/meta/webhook?hub.mode=subscribe&hub.verify_token=meta-token&hub.challenge=abc123`
      );

      expect(response.status).toBe(200);
      expect(await response.text()).toBe('abc123');
    } finally {
      await server.close();
    }
  });

  it('rejects Meta webhook setup with the wrong token', async () => {
    const server = await testServer();
    try {
      const response = await fetch(
        `${server.url}/api/meta/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=abc123`
      );
      const body = await response.json();

      expect(response.status).toBe(403);
      expect(body.code).toBe('META_VERIFY_FAILED');
    } finally {
      await server.close();
    }
  });

  it('validates POST signatures and processes the webhook payload', async () => {
    const server = await testServer();
    const payload = { object: 'page', entry: [{ messaging: [] }] };
    try {
      const response = await fetch(`${server.url}/api/meta/webhook`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-hub-signature-256': 'sha256=test'
        },
        body: JSON.stringify(payload)
      });
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(verifyMetaSignatureMock).toHaveBeenCalledWith(JSON.stringify(payload), 'sha256=test');
      expect(handleMetaWebhookPayloadMock).toHaveBeenCalledWith(payload, {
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

  it('returns signature errors for invalid POST signatures', async () => {
    const { AppError } = await import('../utils/errors.js');
    verifyMetaSignatureMock.mockImplementationOnce(() => {
      throw new AppError(401, 'Invalid Meta webhook signature.', 'META_SIGNATURE_INVALID');
    });
    const server = await testServer();
    try {
      const response = await fetch(`${server.url}/api/meta/webhook`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-hub-signature-256': 'sha256=bad'
        },
        body: JSON.stringify({ object: 'page', entry: [] })
      });
      const body = await response.json();

      expect(response.status).toBe(401);
      expect(body.code).toBe('META_SIGNATURE_INVALID');
      expect(handleMetaWebhookPayloadMock).not.toHaveBeenCalled();
    } finally {
      await server.close();
    }
  });
});
