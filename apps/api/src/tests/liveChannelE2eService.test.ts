import { describe, expect, it, vi } from 'vitest';
import {
  buildProviderObservedLiveChannelEvidence,
  renderLiveChannelE2eMarkdown,
  runLiveChannelE2e,
  type LiveChannelName,
  type ObservedChannelEvent
} from '../services/liveChannelE2eService.js';

const liveConfig = {
  publicApiOrigin: 'https://api.sunaar.example/',
  whatsappVerifyToken: 'wa-verify',
  whatsappAppSecret: 'wa-secret',
  whatsappTestRecipient: '917000000001',
  metaVerifyToken: 'meta-verify',
  metaAppSecret: 'meta-secret',
  facebookTestRecipient: 'fb-test-user',
  instagramTestRecipient: 'ig-test-user'
};

describe('live channel E2E evidence', () => {
  it('never treats a successful synthetic self-post as live provider delivery', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      if (init?.method === 'GET') {
        return new Response(url.searchParams.get('hub.challenge') ?? '', { status: 200 });
      }
      const headers = new Headers(init?.headers);
      expect(headers.get('x-hub-signature-256')).toMatch(/^sha256=[a-f0-9]{64}$/);
      expect(headers.get('x-sunaar-e2e-probe')).toBe('synthetic');
      return new Response(
        JSON.stringify({
          processed: 1,
          results: [{ outbound: { mode: 'cloud', sent: true, provider_message_id: 'provider-accepted-id' } }]
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    });

    const evidence = await runLiveChannelE2e({
      config: liveConfig,
      fetchImpl,
      now: new Date('2026-07-15T08:00:00.000Z'),
      runId: 'unit'
    });

    expect(evidence).toMatchObject({
      schemaVersion: 2,
      provenance: 'synthetic_probe',
      accepted: false,
      publicApiOrigin: 'https://api.sunaar.example',
      channels: {
        whatsapp: {
          webhookVerification: true,
          syntheticInboundProcessed: true,
          providerInboundObserved: false,
          outboundApiAccepted: true,
          deliveryReceiptObserved: false,
          recipientConfirmed: false
        }
      }
    });
    expect(fetchImpl).toHaveBeenCalledTimes(5);
    expect(renderLiveChannelE2eMarkdown(evidence)).toContain('cannot prove live provider delivery');
  });

  it('accepts provider-observed evidence only with signed inbound and delivery receipts plus recipient confirmation', () => {
    const evidence = buildProviderObservedLiveChannelEvidence({
      publicApiOrigin: 'https://api.sunaar.example/',
      events: channelRecord((channel) => observedEvent(channel)),
      webhookSubscriptionConfirmed: channelRecord(() => true),
      recipientConfirmed: channelRecord(() => true),
      now: new Date('2026-07-15T08:00:00.000Z')
    });

    expect(evidence.accepted).toBe(true);
    expect(evidence.provenance).toBe('provider_observed');
    for (const channel of Object.values(evidence.channels)) {
      expect(channel).toMatchObject({
        webhookVerification: true,
        providerInboundObserved: true,
        outboundApiAccepted: true,
        deliveryReceiptObserved: true,
        deliveryStatus: 'delivered',
        recipientConfirmed: true
      });
    }
  });

  it('rejects synthetic event ids and missing provider receipt proof', () => {
    const whatsapp = observedEvent('whatsapp');
    whatsapp.external_message_id = 'live-wa-forged';
    const facebook = observedEvent('facebook');
    facebook.delivery_signature_verified = 0;
    const evidence = buildProviderObservedLiveChannelEvidence({
      publicApiOrigin: 'https://api.sunaar.example',
      events: { whatsapp, facebook, instagram: observedEvent('instagram') },
      webhookSubscriptionConfirmed: channelRecord(() => true),
      recipientConfirmed: channelRecord(() => true)
    });

    expect(evidence.accepted).toBe(false);
    expect(evidence.channels.whatsapp.providerInboundObserved).toBe(false);
    expect(evidence.channels.facebook.deliveryReceiptObserved).toBe(false);
  });
});

function observedEvent(channel: LiveChannelName): ObservedChannelEvent {
  return {
    source_channel: channel,
    external_message_id: `${channel}.provider.inbound.1`,
    chat_session_id: `session-${channel}`,
    reply_payload: JSON.stringify({ answer: 'Hello from Sunaar' }),
    inbound_provenance: 'provider_webhook',
    inbound_signature_verified: 1,
    inbound_payload_sha256: 'a'.repeat(64),
    outbound_status: 'delivered',
    provider_message_id: `${channel}.provider.outbound.1`,
    delivery_status: 'delivered',
    delivery_signature_verified: 1,
    delivery_payload_sha256: 'b'.repeat(64)
  };
}

function channelRecord<T>(factory: (channel: LiveChannelName) => T): Record<LiveChannelName, T> {
  return {
    whatsapp: factory('whatsapp'),
    facebook: factory('facebook'),
    instagram: factory('instagram')
  };
}
