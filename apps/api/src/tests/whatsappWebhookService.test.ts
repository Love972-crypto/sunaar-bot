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

describe('WhatsApp webhook service', () => {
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
      source_channel: 'whatsapp',
      external_thread_id: '917000000001',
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

  it('extracts supported inbound WhatsApp text payloads', async () => {
    const { extractWhatsAppInboundMessages } = await import('../services/whatsappWebhookService.js');

    const messages = extractWhatsAppInboundMessages({
      entry: [
        {
          changes: [
            {
              value: {
                contacts: [{ wa_id: '917000000001', profile: { name: 'Aman' } }],
                messages: [
                  {
                    from: '917000000001',
                    id: 'wamid.1',
                    text: { body: 'gold rate?' }
                  },
                  {
                    from: '917000000002',
                    id: 'wamid.2',
                    interactive: { button_reply: { title: 'show designs' } }
                  },
                  {
                    from: '917000000003',
                    id: 'wamid.3',
                    type: 'image'
                  }
                ]
              }
            }
          ]
        }
      ]
    });

    expect(messages).toEqual([
      expect.objectContaining({
        from: '917000000001',
        messageId: 'wamid.1',
        text: 'gold rate?',
        senderName: 'Aman'
      }),
      expect.objectContaining({
        from: '917000000002',
        messageId: 'wamid.2',
        text: 'show designs',
        senderName: null
      })
    ]);
  });

  it('handles inbound WhatsApp messages through channel ingress and dry-run outbound', async () => {
    const { handleWhatsAppWebhookPayload } = await import('../services/whatsappWebhookService.js');

    const result = await handleWhatsAppWebhookPayload({
      entry: [
        {
          changes: [
            {
              value: {
                messages: [{ from: '917000000001', id: 'wamid.1', text: { body: 'gold rate?' } }]
              }
            }
          ]
        }
      ]
    });

    expect(handleChannelMessageMock).toHaveBeenCalledWith(
      expect.objectContaining({
        source_channel: 'whatsapp',
        text: 'gold rate?',
        external_thread_id: '917000000001',
        external_message_id: 'wamid.1',
        external_sender_id: '917000000001'
      }),
      { outboundMode: 'dry_run' }
    );
    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      processed: 1,
      results: [
        {
          from: '917000000001',
          message_id: 'wamid.1',
          duplicate: false,
          outbound: { mode: 'dry_run', to: '917000000001', text: 'Sunaar reply' }
        }
      ]
    });
  });

  it('uses provider-verified WhatsApp identity for callback lead context', async () => {
    const { handleWhatsAppWebhookPayload } = await import('../services/whatsappWebhookService.js');

    await handleWhatsAppWebhookPayload({
      entry: [
        {
          changes: [
            {
              value: {
                contacts: [{ wa_id: '917000000001', profile: { name: 'Aman' } }],
                messages: [
                  {
                    from: '917000000001',
                    id: 'wamid.lead',
                    text: {
                      body: 'Mujhe callback karo, my name is Attacker phone 9999999999, Chandigarh me gold ring chahiye'
                    }
                  }
                ]
              }
            }
          ]
        }
      ]
    });

    expect(handleChannelMessageMock).toHaveBeenCalledWith(
      expect.objectContaining({
        source_channel: 'whatsapp',
        text: expect.stringMatching(
          /^My name is Aman\. Phone \+91 7000000001\.\nMujhe callback karo/
        ),
        external_sender_id: '917000000001',
        raw_payload: expect.objectContaining({
          verifiedSender: {
            phone: '+91 7000000001',
            profileName: 'Aman',
            source: 'whatsapp_provider'
          },
          originalText: expect.stringContaining('my name is Attacker')
        })
      }),
      { outboundMode: 'dry_run' }
    );
  });

  it('does not send an outbound reply for duplicate WhatsApp events', async () => {
    handleChannelMessageMock.mockResolvedValueOnce({
      source_channel: 'whatsapp',
      external_thread_id: '917000000001',
      outbound_mode: 'duplicate_ignored',
      duplicate: true,
      reply: null
    });
    const { handleWhatsAppWebhookPayload } = await import('../services/whatsappWebhookService.js');

    const result = await handleWhatsAppWebhookPayload({
      entry: [{ changes: [{ value: { messages: [{ from: '917000000001', id: 'wamid.1', text: { body: 'hello' } }] } }] }]
    });

    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(result.results[0]).toMatchObject({ duplicate: true, outbound: null });
  });

  it('routes image and document captions as text while ignoring captionless media', async () => {
    const { handleWhatsAppWebhookPayload } = await import('../services/whatsappWebhookService.js');

    const result = await handleWhatsAppWebhookPayload({
      entry: [
        {
          changes: [
            {
              value: {
                messages: [
                  { from: '917000000001', id: 'wamid.1', text: { body: 'gold rate?' } },
                  {
                    from: '917000000001',
                    id: 'wamid.2',
                    type: 'image',
                    image: { id: 'media-image', caption: 'Is design ka price batao' }
                  },
                  {
                    from: '917000000001',
                    id: 'wamid.3',
                    type: 'document',
                    document: { id: 'media-document', caption: 'Certificate check karo' }
                  },
                  { from: '917000000001', id: 'wamid.4', type: 'image', image: { id: 'captionless' } }
                ]
              }
            }
          ]
        }
      ]
    });

    expect(handleChannelMessageMock).toHaveBeenCalledTimes(3);
    expect(handleChannelMessageMock).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ text: 'Is design ka price batao', external_message_id: 'wamid.2' }),
      { outboundMode: 'dry_run' }
    );
    expect(handleChannelMessageMock).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({ text: 'Certificate check karo', external_message_id: 'wamid.3' }),
      { outboundMode: 'dry_run' }
    );
    expect(result).toMatchObject({ processed: 3, succeeded: 3, failed: 0, ignored: 1 });
  });

  it('exposes a cloud delivery failure and continues processing later batch events', async () => {
    handleChannelMessageMock.mockResolvedValue({
      source_channel: 'whatsapp',
      external_thread_id: '917000000001',
      outbound_mode: 'whatsapp_cloud',
      duplicate: false,
      reply: { answer: 'Sunaar reply' }
    });
    vi.resetModules();
    vi.doMock('../config.js', () => ({
      config: {
        NODE_ENV: 'test',
        WHATSAPP_SEND_MODE: 'cloud',
        WHATSAPP_ACCESS_TOKEN: 'token',
        WHATSAPP_PHONE_NUMBER_ID: 'phone-id',
        WHATSAPP_GRAPH_API_VERSION: 'v20.0',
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
        .mockResolvedValueOnce(new Response('{"messages":[{"id":"wamid.out.2"}]}', { status: 200 }))
    );
    const { handleWhatsAppWebhookPayload } = await import('../services/whatsappWebhookService.js');

    const result = await handleWhatsAppWebhookPayload({
      entry: [
        {
          changes: [
            {
              value: {
                messages: [
                  { from: '917000000001', id: 'wamid.retry', text: { body: 'hello' } },
                  { from: '917000000002', id: 'wamid.next', text: { body: 'showroom?' } }
                ]
              }
            }
          ]
        }
      ]
    });

    expect(globalThis.fetch).toHaveBeenCalledTimes(3);
    expect(handleChannelMessageMock).toHaveBeenCalledTimes(2);
    expect(markChannelEventDeliveryFailedMock).toHaveBeenCalledWith(
      expect.objectContaining({ source_channel: 'whatsapp', external_message_id: 'wamid.retry' }),
      expect.any(String)
    );
    expect(markChannelEventSentMock).toHaveBeenCalledWith(
      expect.objectContaining({ external_message_id: 'wamid.next' }),
      'wamid.out.2'
    );
    expect(result).toMatchObject({
      processed: 2,
      succeeded: 1,
      failed: 1,
      failures: [
        {
          message_id: 'wamid.retry',
          stage: 'outbound_delivery',
          code: 'WHATSAPP_DELIVERY_FAILED'
        }
      ],
      results: [
        { message_id: 'wamid.retry', delivery_failed: true },
        { message_id: 'wamid.next', delivery_failed: false }
      ]
    });
  });

  it('records provider delivery receipts without treating them as customer messages', async () => {
    const { handleWhatsAppWebhookPayload } = await import('../services/whatsappWebhookService.js');

    const result = await handleWhatsAppWebhookPayload({
      entry: [{ changes: [{ value: { statuses: [{ id: 'wamid.outbound.1', status: 'delivered' }] } }] }]
    });

    expect(handleChannelMessageMock).not.toHaveBeenCalled();
    expect(recordChannelDeliveryReceiptMock).toHaveBeenCalledWith(
      'whatsapp',
      'wamid.outbound.1',
      'delivered',
      expect.objectContaining({ id: 'wamid.outbound.1' }),
      undefined
    );
    expect(result).toMatchObject({ processed: 0, delivery_receipts: 1, ignored: 0 });
  });

  it('exposes cloud delivery failure when credentials are missing', async () => {
    vi.resetModules();
    vi.doMock('../config.js', () => ({
      config: {
        NODE_ENV: 'test',
        WHATSAPP_SEND_MODE: 'cloud',
        WHATSAPP_GRAPH_API_VERSION: 'v20.0',
        CHANNEL_SEND_TIMEOUT_MS: 1000,
        CHANNEL_SEND_MAX_ATTEMPTS: 2,
        CHANNEL_SEND_RETRY_DELAY_MS: 0
      }
    }));
    handleChannelMessageMock.mockResolvedValueOnce({
      source_channel: 'whatsapp',
      external_thread_id: '917000000001',
      outbound_mode: 'whatsapp_cloud',
      duplicate: false,
      reply: { answer: 'Sunaar reply' }
    });
    const { handleWhatsAppWebhookPayload } = await import('../services/whatsappWebhookService.js');

    const result = await handleWhatsAppWebhookPayload({
      entry: [{ changes: [{ value: { messages: [{ from: '917000000001', id: 'wamid.no-creds', text: { body: 'hello' } }] } }] }]
    });

    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(markChannelEventDeliveryFailedMock).toHaveBeenCalled();
    expect(result).toMatchObject({
      failed: 1,
      failures: [{ message_id: 'wamid.no-creds', code: 'WHATSAPP_DELIVERY_FAILED' }]
    });
  });

  it('fails closed when the WhatsApp secret is missing by default', async () => {
    vi.resetModules();
    vi.doMock('../config.js', () => ({
      config: {
        NODE_ENV: 'test'
      }
    }));
    const { verifyWhatsAppSignature } = await import('../services/whatsappWebhookService.js');

    expect(() => verifyWhatsAppSignature('{}', undefined)).toThrowError(
      expect.objectContaining({ statusCode: 503, code: 'WHATSAPP_APP_SECRET_MISSING' })
    );
  });

  it('allows unsigned WhatsApp QA only through the explicit non-production unsafe opt-in', async () => {
    process.env.SUNAAR_UNSAFE_ALLOW_UNSIGNED_WEBHOOKS = '1';
    vi.resetModules();
    vi.doMock('../config.js', () => ({
      config: {
        NODE_ENV: 'test'
      }
    }));
    const { verifyWhatsAppSignature } = await import('../services/whatsappWebhookService.js');

    expect(verifyWhatsAppSignature('{}', undefined)).toBe(true);
  });

  it('ignores the unsigned-webhook opt-in in production', async () => {
    process.env.SUNAAR_UNSAFE_ALLOW_UNSIGNED_WEBHOOKS = '1';
    vi.resetModules();
    vi.doMock('../config.js', () => ({
      config: {
        NODE_ENV: 'production'
      }
    }));
    const { verifyWhatsAppSignature } = await import('../services/whatsappWebhookService.js');

    expect(() => verifyWhatsAppSignature('{}', undefined)).toThrowError(
      expect.objectContaining({ statusCode: 503, code: 'WHATSAPP_APP_SECRET_MISSING' })
    );
  });
});
