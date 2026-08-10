import crypto from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const handleChannelMessageMock = vi.hoisted(() => vi.fn());
const claimChannelEventDeliveryMock = vi.hoisted(() => vi.fn());
const markChannelEventDeliveryFailedMock = vi.hoisted(() => vi.fn());
const markChannelEventSentMock = vi.hoisted(() => vi.fn());
const recordChannelDeliveryReceiptMock = vi.hoisted(() => vi.fn());

vi.mock('../services/channelIngressService.js', () => ({
  handleChannelMessage: handleChannelMessageMock,
  claimChannelEventDelivery: claimChannelEventDeliveryMock,
  markChannelEventDeliveryFailed: markChannelEventDeliveryFailedMock,
  markChannelEventSent: markChannelEventSentMock,
  recordChannelDeliveryReceipt: recordChannelDeliveryReceiptMock
}));

describe('Meta webhook service', () => {
  beforeEach(() => {
    handleChannelMessageMock.mockReset();
    claimChannelEventDeliveryMock.mockReset();
    markChannelEventDeliveryFailedMock.mockReset();
    markChannelEventSentMock.mockReset();
    recordChannelDeliveryReceiptMock.mockReset();
    claimChannelEventDeliveryMock.mockResolvedValue(true);
    markChannelEventDeliveryFailedMock.mockResolvedValue(undefined);
    markChannelEventSentMock.mockResolvedValue(undefined);
    recordChannelDeliveryReceiptMock.mockResolvedValue(undefined);
    handleChannelMessageMock.mockResolvedValue({
      source_channel: 'facebook',
      external_thread_id: 'fb-user-1',
      outbound_mode: 'dry_run',
      duplicate: false,
      reply: { answer: 'Sunaar reply' }
    });
    vi.stubGlobal('fetch', vi.fn());
    delete process.env.SUNAAR_QA_OFFLINE;
    delete process.env.SUNAAR_UNSAFE_ALLOW_UNSIGNED_WEBHOOKS;
  });

  afterEach(() => {
    delete process.env.SUNAAR_UNSAFE_ALLOW_UNSIGNED_WEBHOOKS;
    vi.doUnmock('../config.js');
    vi.resetModules();
  });

  it('extracts Facebook and Instagram DM text, quick replies, and postbacks', async () => {
    const { extractMetaInboundMessages } = await import('../services/metaWebhookService.js');

    const facebook = extractMetaInboundMessages({
      object: 'page',
      entry: [
        {
          messaging: [
            { sender: { id: 'fb-user-1' }, recipient: { id: 'page-1' }, message: { mid: 'm-fb-1', text: 'price?' } },
            {
              sender: { id: 'fb-user-2' },
              recipient: { id: 'page-1' },
              message: { mid: 'm-fb-2', quick_reply: { payload: 'show designs' } }
            },
            { sender: { id: 'fb-user-3' }, recipient: { id: 'page-1' }, delivery: { mids: ['m-fb-3'] } }
          ]
        }
      ]
    });
    const instagram = extractMetaInboundMessages({
      object: 'instagram',
      entry: [
        {
          messaging: [
            {
              sender: { id: 'ig-user-1' },
              recipient: { id: 'ig-business-1' },
              timestamp: 1720000000000,
              postback: { title: 'Details' }
            }
          ]
        }
      ]
    });

    expect(facebook).toEqual([
      expect.objectContaining({ sourceChannel: 'facebook', senderId: 'fb-user-1', messageId: 'm-fb-1', text: 'price?' }),
      expect.objectContaining({ sourceChannel: 'facebook', senderId: 'fb-user-2', messageId: 'm-fb-2', text: 'show designs' })
    ]);
    expect(instagram).toEqual([
      expect.objectContaining({
        sourceChannel: 'instagram',
        senderId: 'ig-user-1',
        text: 'Details',
        messageId: expect.stringMatching(/^meta-fallback-/)
      })
    ]);
  });

  it('handles Facebook DM payloads through channel ingress and dry-run outbound', async () => {
    const { handleMetaWebhookPayload } = await import('../services/metaWebhookService.js');

    const result = await handleMetaWebhookPayload({
      object: 'page',
      entry: [
        {
          messaging: [
            { sender: { id: 'fb-user-1' }, recipient: { id: 'page-1' }, message: { mid: 'm-fb-1', text: 'gold rate?' } }
          ]
        }
      ]
    });

    expect(handleChannelMessageMock).toHaveBeenCalledWith(
      expect.objectContaining({
        source_channel: 'facebook',
        text: 'gold rate?',
        external_thread_id: 'fb-user-1',
        external_message_id: 'm-fb-1',
        external_sender_id: 'fb-user-1'
      }),
      { outboundMode: 'dry_run' }
    );
    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      processed: 1,
      ignored: 0,
      results: [
        {
          source_channel: 'facebook',
          from: 'fb-user-1',
          message_id: 'm-fb-1',
          duplicate: false,
          outbound: { mode: 'dry_run', channel: 'facebook', to: 'fb-user-1', text: 'Sunaar reply' }
        }
      ]
    });
  });

  it('handles Instagram DM payloads through channel ingress', async () => {
    const { handleMetaWebhookPayload } = await import('../services/metaWebhookService.js');

    await handleMetaWebhookPayload({
      object: 'instagram',
      entry: [
        {
          messaging: [
            { sender: { id: 'ig-user-1' }, recipient: { id: 'ig-business-1' }, message: { mid: 'm-ig-1', text: 'details?' } }
          ]
        }
      ]
    });

    expect(handleChannelMessageMock).toHaveBeenCalledWith(
      expect.objectContaining({
        source_channel: 'instagram',
        text: 'details?',
        external_thread_id: 'ig-user-1',
        external_message_id: 'm-ig-1',
        external_sender_id: 'ig-user-1'
      }),
      { outboundMode: 'dry_run' }
    );
  });

  it('counts attachment-only, read, and delivery events as ignored', async () => {
    const { handleMetaWebhookPayload } = await import('../services/metaWebhookService.js');

    const result = await handleMetaWebhookPayload({
      object: 'page',
      entry: [
        {
          messaging: [
            { sender: { id: 'fb-user-1' }, recipient: { id: 'page-1' }, message: { mid: 'm-fb-1', text: 'hello' } },
            { sender: { id: 'fb-user-1' }, recipient: { id: 'page-1' }, message: { mid: 'm-fb-2', attachments: [] } },
            { sender: { id: 'fb-user-1' }, recipient: { id: 'page-1' }, read: { watermark: 1 } },
            { sender: { id: 'fb-user-1' }, recipient: { id: 'page-1' }, delivery: { mids: ['m-fb-1'] } }
          ]
        }
      ]
    });

    expect(handleChannelMessageMock).toHaveBeenCalledOnce();
    expect(recordChannelDeliveryReceiptMock).toHaveBeenCalledWith(
      'facebook',
      'm-fb-1',
      'delivered',
      expect.any(Object),
      undefined
    );
    expect(result).toMatchObject({ processed: 1, delivery_receipts: 1, ignored: 2 });
  });

  it('does not send outbound replies for duplicate DM events', async () => {
    handleChannelMessageMock.mockResolvedValueOnce({
      source_channel: 'instagram',
      external_thread_id: 'ig-user-1',
      outbound_mode: 'duplicate_ignored',
      duplicate: true,
      reply: null
    });
    const { handleMetaWebhookPayload } = await import('../services/metaWebhookService.js');

    const result = await handleMetaWebhookPayload({
      object: 'instagram',
      entry: [{ messaging: [{ sender: { id: 'ig-user-1' }, message: { mid: 'm-ig-1', text: 'hello' } }] }]
    });

    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(result.results[0]).toMatchObject({ duplicate: true, outbound: null });
  });

  it('exposes a Meta cloud delivery failure and continues processing later batch events', async () => {
    handleChannelMessageMock.mockResolvedValue({
      source_channel: 'instagram',
      external_thread_id: 'ig-user-1',
      outbound_mode: 'meta_cloud',
      duplicate: false,
      reply: { answer: 'Sunaar reply' }
    });
    vi.resetModules();
    vi.doMock('../config.js', () => ({
      config: {
        NODE_ENV: 'test',
        META_SEND_MODE: 'cloud',
        META_PAGE_ACCESS_TOKEN: 'token',
        META_GRAPH_API_VERSION: 'v20.0',
        CHANNEL_SEND_TIMEOUT_MS: 1000,
        CHANNEL_SEND_MAX_ATTEMPTS: 2,
        CHANNEL_SEND_RETRY_DELAY_MS: 0
      }
    }));
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(new Response('{"error":"temporary"}', { status: 503 }))
        .mockResolvedValueOnce(new Response('{"error":"temporary"}', { status: 503 }))
        .mockResolvedValueOnce(new Response('{"message_id":"meta.out.2"}', { status: 200 }))
    );
    const { handleMetaWebhookPayload } = await import('../services/metaWebhookService.js');

    const result = await handleMetaWebhookPayload({
      object: 'instagram',
      entry: [
        {
          messaging: [
            { sender: { id: 'ig-user-1' }, message: { mid: 'm-ig-retry', text: 'hello' } },
            { sender: { id: 'ig-user-2' }, message: { mid: 'm-ig-next', text: 'showroom?' } }
          ]
        }
      ]
    });

    expect(globalThis.fetch).toHaveBeenCalledTimes(3);
    expect(handleChannelMessageMock).toHaveBeenCalledTimes(2);
    expect(markChannelEventDeliveryFailedMock).toHaveBeenCalledWith(
      expect.objectContaining({ source_channel: 'instagram', external_message_id: 'm-ig-retry' }),
      expect.any(String)
    );
    expect(markChannelEventSentMock).toHaveBeenCalledWith(
      expect.objectContaining({ external_message_id: 'm-ig-next' }),
      'meta.out.2'
    );
    expect(result).toMatchObject({
      processed: 2,
      succeeded: 1,
      failed: 1,
      failures: [
        {
          message_id: 'm-ig-retry',
          stage: 'outbound_delivery',
          code: 'META_DELIVERY_FAILED'
        }
      ],
      results: [
        { message_id: 'm-ig-retry', delivery_failed: true },
        { message_id: 'm-ig-next', delivery_failed: false }
      ]
    });
  });

  it('ignores Meta echo messages so outbound replies cannot loop back into the bot', async () => {
    const { handleMetaWebhookPayload } = await import('../services/metaWebhookService.js');

    const result = await handleMetaWebhookPayload({
      object: 'page',
      entry: [
        {
          messaging: [
            {
              sender: { id: 'page-1' },
              recipient: { id: 'fb-user-1' },
              message: { mid: 'm-echo-1', text: 'Sunaar reply', is_echo: true }
            }
          ]
        }
      ]
    });

    expect(handleChannelMessageMock).not.toHaveBeenCalled();
    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(result).toMatchObject({ processed: 0, ignored: 1 });
  });

  it('exposes cloud delivery failure when the page token is missing', async () => {
    vi.resetModules();
    vi.doMock('../config.js', () => ({
      config: {
        NODE_ENV: 'test',
        META_SEND_MODE: 'cloud',
        META_GRAPH_API_VERSION: 'v20.0',
        CHANNEL_SEND_TIMEOUT_MS: 1000,
        CHANNEL_SEND_MAX_ATTEMPTS: 2,
        CHANNEL_SEND_RETRY_DELAY_MS: 0
      }
    }));
    handleChannelMessageMock.mockResolvedValueOnce({
      source_channel: 'instagram',
      external_thread_id: 'ig-user-1',
      outbound_mode: 'meta_cloud',
      duplicate: false,
      reply: { answer: 'Sunaar reply' }
    });
    const { handleMetaWebhookPayload } = await import('../services/metaWebhookService.js');

    const result = await handleMetaWebhookPayload({
      object: 'instagram',
      entry: [{ messaging: [{ sender: { id: 'ig-user-1' }, message: { mid: 'm-no-creds', text: 'hello' } }] }]
    });

    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(markChannelEventDeliveryFailedMock).toHaveBeenCalled();
    expect(result).toMatchObject({
      failed: 1,
      failures: [{ message_id: 'm-no-creds', code: 'META_DELIVERY_FAILED' }]
    });
  });

  it('validates configured Meta signatures and rejects invalid signatures', async () => {
    vi.resetModules();
    vi.doMock('../config.js', () => ({
      config: {
        NODE_ENV: 'test',
        META_APP_SECRET: 'meta-secret',
        META_SEND_MODE: 'dry_run',
        META_GRAPH_API_VERSION: 'v20.0'
      }
    }));
    const { verifyMetaSignature } = await import('../services/metaWebhookService.js');
    const rawBody = JSON.stringify({ object: 'page' });
    const valid = `sha256=${crypto.createHmac('sha256', 'meta-secret').update(rawBody).digest('hex')}`;

    expect(verifyMetaSignature(rawBody, valid)).toBe(true);
    expect(() => verifyMetaSignature(rawBody, 'sha256=bad')).toThrow(/Invalid Meta webhook signature/);

    vi.doUnmock('../config.js');
    vi.resetModules();
  });

  it('requires a Meta app secret in production', async () => {
    vi.resetModules();
    vi.doMock('../config.js', () => ({
      config: {
        NODE_ENV: 'production',
        META_SEND_MODE: 'dry_run',
        META_GRAPH_API_VERSION: 'v20.0'
      }
    }));
    const { verifyMetaSignature } = await import('../services/metaWebhookService.js');

    expect(() => verifyMetaSignature('{}', undefined)).toThrow(/Meta app secret is not configured/);

    vi.doUnmock('../config.js');
    vi.resetModules();
  });

  it('fails closed when the Meta app secret is missing outside production by default', async () => {
    vi.resetModules();
    vi.doMock('../config.js', () => ({
      config: {
        NODE_ENV: 'test',
        META_SEND_MODE: 'dry_run',
        META_GRAPH_API_VERSION: 'v20.0'
      }
    }));
    const { verifyMetaSignature } = await import('../services/metaWebhookService.js');

    expect(() => verifyMetaSignature('{}', undefined)).toThrowError(
      expect.objectContaining({ statusCode: 503, code: 'META_APP_SECRET_MISSING' })
    );
  });

  it('allows unsigned Meta QA only through the explicit non-production unsafe opt-in', async () => {
    process.env.SUNAAR_UNSAFE_ALLOW_UNSIGNED_WEBHOOKS = '1';
    vi.resetModules();
    vi.doMock('../config.js', () => ({
      config: {
        NODE_ENV: 'test',
        META_SEND_MODE: 'dry_run',
        META_GRAPH_API_VERSION: 'v20.0'
      }
    }));
    const { verifyMetaSignature } = await import('../services/metaWebhookService.js');

    expect(verifyMetaSignature('{}', undefined)).toBe(true);
  });

  it('ignores the unsigned Meta opt-in in production', async () => {
    process.env.SUNAAR_UNSAFE_ALLOW_UNSIGNED_WEBHOOKS = '1';
    vi.resetModules();
    vi.doMock('../config.js', () => ({
      config: {
        NODE_ENV: 'production',
        META_SEND_MODE: 'dry_run',
        META_GRAPH_API_VERSION: 'v20.0'
      }
    }));
    const { verifyMetaSignature } = await import('../services/metaWebhookService.js');

    expect(() => verifyMetaSignature('{}', undefined)).toThrowError(
      expect.objectContaining({ statusCode: 503, code: 'META_APP_SECRET_MISSING' })
    );
  });
});
