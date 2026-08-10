import crypto from 'node:crypto';
import { fetchWithBoundedRetry } from './channelDeliveryService.js';

export type LiveChannelName = 'whatsapp' | 'facebook' | 'instagram';
export type LiveEvidenceProvenance = 'synthetic_probe' | 'provider_observed';

export type LiveChannelEvidence = {
  webhookVerification: boolean;
  syntheticInboundProcessed: boolean;
  providerInboundObserved: boolean;
  inboundEventId: string | null;
  outboundApiAccepted: boolean;
  providerMessageId: string | null;
  deliveryReceiptObserved: boolean;
  deliveryStatus: 'delivered' | 'read' | null;
  recipientConfirmed: boolean;
  detail: string;
};

export type LiveChannelE2eEvidence = {
  schemaVersion: 2;
  provenance: LiveEvidenceProvenance;
  generatedAt: string;
  publicApiOrigin: string;
  accepted: boolean;
  channels: Record<LiveChannelName, LiveChannelEvidence>;
};

export type ObservedChannelEvent = {
  source_channel: string;
  external_message_id: string;
  chat_session_id: string | null;
  reply_payload: string | null;
  inbound_provenance: string | null;
  inbound_signature_verified: boolean | number | null;
  inbound_payload_sha256: string | null;
  outbound_status: string | null;
  provider_message_id: string | null;
  delivery_status: string | null;
  delivery_signature_verified: boolean | number | null;
  delivery_payload_sha256: string | null;
};

type LiveChannelE2eConfig = {
  publicApiOrigin: string;
  whatsappVerifyToken: string;
  whatsappAppSecret: string;
  whatsappTestRecipient: string;
  metaVerifyToken: string;
  metaAppSecret: string;
  facebookTestRecipient: string;
  instagramTestRecipient: string;
};

type RunOptions = {
  config: LiveChannelE2eConfig;
  fetchImpl?: typeof fetch;
  now?: Date;
  requestTimeoutMs?: number;
  runId?: string;
};

type InboundProbe = {
  syntheticInboundProcessed: boolean;
  outboundApiAccepted: boolean;
  providerMessageId: string | null;
  detail: string;
};

export async function runLiveChannelE2e(options: RunOptions): Promise<LiveChannelE2eEvidence> {
  const now = options.now ?? new Date();
  const runId = options.runId ?? now.toISOString().replace(/[^0-9]/g, '').slice(0, 14);
  const origin = normalizeOrigin(options.config.publicApiOrigin);
  const request = (url: string, init: RequestInit) =>
    fetchWithBoundedRetry(url, init, {
      maxAttempts: 2,
      retryDelayMs: 250,
      timeoutMs: options.requestTimeoutMs ?? 10_000,
      fetchImpl: options.fetchImpl
    });

  const whatsappVerification = await verifyWebhook(
    `${origin}/api/whatsapp/webhook`,
    options.config.whatsappVerifyToken,
    request
  );
  const whatsappInbound = await probeInbound(
    `${origin}/api/whatsapp/webhook`,
    whatsappPayload(options.config.whatsappTestRecipient, runId),
    options.config.whatsappAppSecret,
    request
  );
  const metaVerification = await verifyWebhook(`${origin}/api/meta/webhook`, options.config.metaVerifyToken, request);
  const facebookInbound = await probeInbound(
    `${origin}/api/meta/webhook`,
    metaPayload('page', options.config.facebookTestRecipient, `live-fb-${runId}`),
    options.config.metaAppSecret,
    request
  );
  const instagramInbound = await probeInbound(
    `${origin}/api/meta/webhook`,
    metaPayload('instagram', options.config.instagramTestRecipient, `live-ig-${runId}`),
    options.config.metaAppSecret,
    request
  );

  return {
    schemaVersion: 2,
    provenance: 'synthetic_probe',
    generatedAt: now.toISOString(),
    publicApiOrigin: origin,
    accepted: false,
    channels: {
      whatsapp: syntheticChannelEvidence(whatsappVerification, whatsappInbound),
      facebook: syntheticChannelEvidence(metaVerification, facebookInbound),
      instagram: syntheticChannelEvidence(metaVerification, instagramInbound)
    }
  };
}

export function buildProviderObservedLiveChannelEvidence(input: {
  publicApiOrigin: string;
  events: Record<LiveChannelName, ObservedChannelEvent | null>;
  webhookSubscriptionConfirmed: Record<LiveChannelName, boolean>;
  recipientConfirmed: Record<LiveChannelName, boolean>;
  now?: Date;
}): LiveChannelE2eEvidence {
  const channels = Object.fromEntries(
    (['whatsapp', 'facebook', 'instagram'] as const).map((channel) => [
      channel,
      observedChannelEvidence(
        channel,
        input.events[channel],
        input.webhookSubscriptionConfirmed[channel],
        input.recipientConfirmed[channel]
      )
    ])
  ) as Record<LiveChannelName, LiveChannelEvidence>;
  const accepted = Object.values(channels).every(isAcceptedObservedChannel);
  return {
    schemaVersion: 2,
    provenance: 'provider_observed',
    generatedAt: (input.now ?? new Date()).toISOString(),
    publicApiOrigin: normalizeOrigin(input.publicApiOrigin),
    accepted,
    channels
  };
}

export function renderLiveChannelE2eMarkdown(evidence: LiveChannelE2eEvidence) {
  const lines = [
    '# Live Channel E2E Evidence',
    '',
    `Generated: ${evidence.generatedAt}`,
    `Public API origin: ${evidence.publicApiOrigin}`,
    `Provenance: ${evidence.provenance}`,
    `Accepted: ${evidence.accepted}`,
    '',
    '## Channels',
    ''
  ];
  for (const [name, channel] of Object.entries(evidence.channels)) {
    lines.push(
      `- ${name}: webhook=${channel.webhookVerification}, provider_inbound=${channel.providerInboundObserved}, ` +
        `api_accepted=${channel.outboundApiAccepted}, delivery_receipt=${channel.deliveryReceiptObserved}, ` +
        `recipient_confirmed=${channel.recipientConfirmed}; ${channel.detail}`
    );
  }
  if (evidence.provenance === 'synthetic_probe') {
    lines.push('', 'Synthetic probes validate endpoint wiring only and cannot prove live provider delivery.');
  }
  return `${lines.join('\n')}\n`;
}

function syntheticChannelEvidence(webhookVerification: boolean, inbound: InboundProbe): LiveChannelEvidence {
  return {
    webhookVerification,
    syntheticInboundProcessed: inbound.syntheticInboundProcessed,
    providerInboundObserved: false,
    inboundEventId: null,
    outboundApiAccepted: inbound.outboundApiAccepted,
    providerMessageId: inbound.providerMessageId,
    deliveryReceiptObserved: false,
    deliveryStatus: null,
    recipientConfirmed: false,
    detail: `Synthetic signed webhook probe only. ${inbound.detail}`
  };
}

function observedChannelEvidence(
  channel: LiveChannelName,
  event: ObservedChannelEvent | null,
  webhookVerification: boolean,
  recipientConfirmed: boolean
): LiveChannelEvidence {
  const inboundEventId = nonEmpty(event?.external_message_id);
  const verifiedInbound =
    event?.source_channel === channel &&
    event?.inbound_provenance === 'provider_webhook' &&
    isTrue(event?.inbound_signature_verified) &&
    isSha256(event?.inbound_payload_sha256) &&
    Boolean(nonEmpty(event?.chat_session_id)) &&
    hasStoredReply(event?.reply_payload) &&
    Boolean(inboundEventId) &&
    !isSyntheticEventId(inboundEventId!);
  const providerMessageId = nonEmpty(event?.provider_message_id);
  const outboundApiAccepted =
    verifiedInbound && Boolean(providerMessageId) && ['accepted', 'delivered'].includes(event?.outbound_status ?? '');
  const deliveryStatus = event?.delivery_status === 'read' ? 'read' : event?.delivery_status === 'delivered' ? 'delivered' : null;
  const deliveryReceiptObserved =
    outboundApiAccepted &&
    Boolean(deliveryStatus) &&
    isTrue(event?.delivery_signature_verified) &&
    isSha256(event?.delivery_payload_sha256);
  return {
    webhookVerification,
    syntheticInboundProcessed: false,
    providerInboundObserved: verifiedInbound,
    inboundEventId: verifiedInbound ? inboundEventId : null,
    outboundApiAccepted,
    providerMessageId: outboundApiAccepted ? providerMessageId : null,
    deliveryReceiptObserved,
    deliveryStatus: deliveryReceiptObserved ? deliveryStatus : null,
    recipientConfirmed,
    detail: verifiedInbound
      ? `Provider event ${safeId(inboundEventId)}; outbound ${safeId(providerMessageId)}; delivery=${deliveryStatus ?? 'missing'}.`
      : 'No cryptographically verified provider-originated inbound event was found.'
  };
}

function isAcceptedObservedChannel(channel: LiveChannelEvidence) {
  return (
    channel.webhookVerification &&
    channel.providerInboundObserved &&
    channel.outboundApiAccepted &&
    channel.deliveryReceiptObserved &&
    Boolean(channel.deliveryStatus) &&
    channel.recipientConfirmed
  );
}

async function verifyWebhook(
  webhookUrl: string,
  token: string,
  request: (url: string, init: RequestInit) => Promise<{ response: Response; attempts: number }>
) {
  const challenge = `sunaar-live-${crypto.randomBytes(8).toString('hex')}`;
  const url = new URL(webhookUrl);
  url.searchParams.set('hub.mode', 'subscribe');
  url.searchParams.set('hub.verify_token', token);
  url.searchParams.set('hub.challenge', challenge);
  try {
    const { response } = await request(url.toString(), { method: 'GET' });
    return response.ok && (await response.text()) === challenge;
  } catch {
    return false;
  }
}

async function probeInbound(
  webhookUrl: string,
  payload: Record<string, unknown>,
  appSecret: string,
  request: (url: string, init: RequestInit) => Promise<{ response: Response; attempts: number }>
): Promise<InboundProbe> {
  const rawBody = JSON.stringify(payload);
  const signature = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
  try {
    const { response, attempts } = await request(webhookUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-hub-signature-256': signature,
        'x-sunaar-e2e-probe': 'synthetic'
      },
      body: rawBody
    });
    const body = (await response.json().catch(() => null)) as Record<string, any> | null;
    const result = Array.isArray(body?.results) ? body.results[0] : null;
    const syntheticInboundProcessed = response.ok && body?.processed === 1;
    const outboundApiAccepted = result?.outbound?.mode === 'cloud' && result?.outbound?.sent === true;
    const providerMessageId = nonEmpty(result?.outbound?.provider_message_id);
    return {
      syntheticInboundProcessed,
      outboundApiAccepted,
      providerMessageId,
      detail: `HTTP ${response.status}; attempts=${attempts}; code=${safeCode(body?.code)}; delivery not observed.`
    };
  } catch (error) {
    return {
      syntheticInboundProcessed: false,
      outboundApiAccepted: false,
      providerMessageId: null,
      detail: `Request failed: ${safeError(error)}`
    };
  }
}

function whatsappPayload(recipient: string, runId: string) {
  return {
    object: 'whatsapp_business_account',
    entry: [{ changes: [{ value: { messages: [{ from: recipient, id: `live-wa-${runId}`, text: { body: 'Hi' } }] } }] }]
  };
}

function metaPayload(object: 'page' | 'instagram', recipient: string, messageId: string) {
  return {
    object,
    entry: [
      {
        messaging: [
          {
            sender: { id: recipient },
            recipient: { id: 'sunaar-live-e2e' },
            message: { mid: messageId, text: 'Hi' }
          }
        ]
      }
    ]
  };
}

function normalizeOrigin(value: string) {
  return value.replace(/\/+$/, '');
}

function nonEmpty(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function isTrue(value: unknown) {
  return value === true || value === 1;
}

function isSha256(value: unknown) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/i.test(value);
}

function hasStoredReply(value: string | null | undefined) {
  if (!value) return false;
  try {
    const parsed = JSON.parse(value) as { answer?: unknown };
    return typeof parsed.answer === 'string' && parsed.answer.trim().length > 0;
  } catch {
    return false;
  }
}

function isSyntheticEventId(value: string) {
  return /^(live-(wa|fb|ig)-|synthetic-|test-|debug-)/i.test(value);
}

function safeId(value: string | null) {
  if (!value) return 'missing';
  return value.replace(/[^a-z0-9._:-]/gi, '').slice(0, 100) || 'invalid';
}

function safeCode(value: unknown) {
  return typeof value === 'string' && /^[A-Z0-9_]+$/.test(value) ? value : 'none';
}

function safeError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/[\r\n]+/g, ' ').slice(0, 200);
}
