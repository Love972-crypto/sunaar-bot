import crypto from 'node:crypto';
import { config } from '../config.js';
import { AppError } from '../utils/errors.js';
import { fetchWithBoundedRetry } from './channelDeliveryService.js';
import {
  claimChannelEventDelivery,
  type ChannelProviderEvidence,
  handleChannelMessage,
  markChannelEventDeliveryFailed,
  markChannelEventSent,
  recordChannelDeliveryReceipt,
  type ChannelOutboundMode,
  type SimulatedChannel
} from './channelIngressService.js';

type MetaPayload = {
  object?: string;
  entry?: Array<{
    messaging?: Array<Record<string, any>>;
  }>;
};

export type MetaInboundMessage = {
  sourceChannel: Extract<SimulatedChannel, 'facebook' | 'instagram'>;
  senderId: string;
  recipientId: string | null;
  messageId: string;
  text: string;
  raw: Record<string, unknown>;
};

export type MetaDeliveryReceipt = {
  sourceChannel: Extract<SimulatedChannel, 'facebook' | 'instagram'>;
  providerMessageId: string;
  status: 'delivered';
  raw: Record<string, unknown>;
};

export function extractMetaInboundMessages(payload: unknown): MetaInboundMessage[] {
  const body = payload as MetaPayload;
  const sourceChannel = metaSourceChannel(body.object);
  if (!sourceChannel) return [];

  const messages: MetaInboundMessage[] = [];
  for (const entry of body.entry ?? []) {
    for (const event of entry.messaging ?? []) {
      if (event.message?.is_echo === true || event.message?.is_self === true || event.is_self === true) continue;
      const senderId = typeof event.sender?.id === 'string' ? event.sender.id.trim() : '';
      const recipientId = typeof event.recipient?.id === 'string' ? event.recipient.id.trim() : null;
      const text = extractMetaMessageText(event);
      if (!senderId || !text) continue;
      messages.push({
        sourceChannel,
        senderId,
        recipientId,
        messageId: extractMetaMessageId(event, senderId, recipientId, text),
        text,
        raw: event
      });
    }
  }
  return messages;
}

export function extractMetaDeliveryReceipts(payload: unknown): MetaDeliveryReceipt[] {
  const body = payload as MetaPayload;
  const sourceChannel = metaSourceChannel(body.object);
  if (!sourceChannel) return [];
  const receipts: MetaDeliveryReceipt[] = [];
  for (const entry of body.entry ?? []) {
    for (const event of entry.messaging ?? []) {
      const mids = Array.isArray(event.delivery?.mids) ? event.delivery.mids : [];
      for (const mid of mids) {
        const providerMessageId = typeof mid === 'string' ? mid.trim() : '';
        if (!providerMessageId) continue;
        receipts.push({ sourceChannel, providerMessageId, status: 'delivered', raw: event });
      }
    }
  }
  return receipts;
}

export function verifyMetaSignature(rawBody: string, signatureHeader: string | undefined) {
  if (!config.META_APP_SECRET) {
    if (
      config.NODE_ENV !== 'production' &&
      process.env.SUNAAR_UNSAFE_ALLOW_UNSIGNED_WEBHOOKS === '1'
    ) {
      return true;
    }
    throw new AppError(503, 'Meta app secret is not configured.', 'META_APP_SECRET_MISSING');
  }
  if (!signatureHeader?.startsWith('sha256=')) {
    throw new AppError(401, 'Invalid Meta webhook signature.', 'META_SIGNATURE_INVALID');
  }
  const expected = `sha256=${crypto.createHmac('sha256', config.META_APP_SECRET).update(rawBody).digest('hex')}`;
  const left = Buffer.from(signatureHeader);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) {
    throw new AppError(401, 'Invalid Meta webhook signature.', 'META_SIGNATURE_INVALID');
  }
  return true;
}

export async function handleMetaWebhookPayload(payload: unknown, options: { providerEvidence?: ChannelProviderEvidence } = {}) {
  const inbound = extractMetaInboundMessages(payload);
  const deliveryReceipts = extractMetaDeliveryReceipts(payload);
  const rawEventCount = countMetaRawEvents(payload);
  for (const receipt of deliveryReceipts) {
    await recordChannelDeliveryReceipt(
      receipt.sourceChannel,
      receipt.providerMessageId,
      receipt.status,
      receipt.raw,
      options.providerEvidence
    );
  }
  const results: Array<{
    source_channel: Extract<SimulatedChannel, 'facebook' | 'instagram'>;
    from: string;
    message_id: string;
    duplicate: boolean | undefined;
    outbound: Awaited<ReturnType<typeof sendMetaText>> | null;
    delivery_failed: boolean;
    error: string | null;
  }> = [];
  const failures: Array<{
    source_channel: Extract<SimulatedChannel, 'facebook' | 'instagram'>;
    from: string;
    message_id: string;
    stage: 'processing' | 'outbound_delivery';
    code: 'META_EVENT_FAILED' | 'META_DELIVERY_FAILED';
    error: string;
  }> = [];

  for (const message of inbound) {
    const eventInput = {
      source_channel: message.sourceChannel,
      text: message.text,
      external_thread_id: message.senderId,
      external_message_id: message.messageId,
      external_sender_id: message.senderId,
      raw_payload: { recipientId: message.recipientId, message: message.raw }
    };
    let duplicate: boolean | undefined;
    let outbound: Awaited<ReturnType<typeof sendMetaText>> | null = null;
    try {
      const channelResult = await handleChannelMessage(
        eventInput,
        { outboundMode: metaOutboundMode(), providerEvidence: options.providerEvidence }
      );
      duplicate = channelResult.duplicate;
      const deliveryClaimed =
        channelResult.reply && !channelResult.duplicate && channelResult.outbound_mode === 'meta_cloud'
          ? await claimChannelEventDelivery(eventInput)
          : true;
      outbound =
        channelResult.reply && !channelResult.duplicate && deliveryClaimed
          ? await sendMetaText(message.sourceChannel, message.senderId, String(channelResult.reply.answer ?? ''))
          : null;
      if (isFailedCloudDelivery(outbound)) {
        const deliveryError = deliveryFailureReason(outbound);
        const markError = await markChannelEventDeliveryFailed(eventInput, deliveryError)
          .then(() => null)
          .catch((error) => deliveryErrorMessage(error));
        const error = markError
          ? `${deliveryError} Failed to persist retry state: ${markError}`
          : deliveryError;
        failures.push({
          source_channel: message.sourceChannel,
          from: message.senderId,
          message_id: message.messageId,
          stage: 'outbound_delivery',
          code: 'META_DELIVERY_FAILED',
          error
        });
        results.push({
          source_channel: message.sourceChannel,
          from: message.senderId,
          message_id: message.messageId,
          duplicate,
          outbound,
          delivery_failed: true,
          error
        });
        continue;
      }
      if (isSuccessfulCloudDelivery(outbound)) {
        await markChannelEventSent(eventInput, outbound.provider_message_id);
      }
      results.push({
        source_channel: message.sourceChannel,
        from: message.senderId,
        message_id: message.messageId,
        duplicate,
        outbound,
        delivery_failed: false,
        error: null
      });
    } catch (error) {
      const messageError = deliveryErrorMessage(error);
      failures.push({
        source_channel: message.sourceChannel,
        from: message.senderId,
        message_id: message.messageId,
        stage: 'processing',
        code: 'META_EVENT_FAILED',
        error: messageError
      });
      results.push({
        source_channel: message.sourceChannel,
        from: message.senderId,
        message_id: message.messageId,
        duplicate,
        outbound,
        delivery_failed: true,
        error: messageError
      });
    }
  }

  return {
    processed: results.length,
    succeeded: results.length - failures.length,
    failed: failures.length,
    delivery_receipts: deliveryReceipts.length,
    ignored: Math.max(0, rawEventCount - results.length - countMetaReceiptEvents(payload)),
    failures,
    results
  };
}

export async function sendMetaText(
  sourceChannel: Extract<SimulatedChannel, 'facebook' | 'instagram'>,
  recipientId: string,
  text: string
) {
  const body = text.trim().slice(0, 2000);
  if (!body) return { mode: 'disabled', channel: sourceChannel, skipped_reason: 'empty_reply' };
  if (process.env.SUNAAR_QA_OFFLINE === '1') {
    return { mode: 'dry_run', channel: sourceChannel, to: recipientId, text: body, skipped_reason: 'qa_offline' };
  }
  if (config.META_SEND_MODE !== 'cloud') {
    return { mode: config.META_SEND_MODE, channel: sourceChannel, to: recipientId, text: body };
  }
  if (!config.META_PAGE_ACCESS_TOKEN) {
    return {
      mode: 'cloud',
      channel: sourceChannel,
      to: recipientId,
      sent: false,
      status: null,
      error: 'cloud_credentials_missing',
      attempts: 0
    };
  }

  try {
    const { response, attempts } = await fetchWithBoundedRetry(
      `https://graph.facebook.com/${config.META_GRAPH_API_VERSION}/me/messages`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${config.META_PAGE_ACCESS_TOKEN}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          recipient: { id: recipientId },
          messaging_type: 'RESPONSE',
          message: { text: body }
        })
      },
      {
        maxAttempts: config.CHANNEL_SEND_MAX_ATTEMPTS,
        retryDelayMs: config.CHANNEL_SEND_RETRY_DELAY_MS,
        timeoutMs: config.CHANNEL_SEND_TIMEOUT_MS
      }
    );
    if (!response.ok) {
      const errorText = await response.text().catch(() => response.statusText);
      return {
        mode: 'cloud',
        channel: sourceChannel,
        to: recipientId,
        sent: false,
        status: response.status,
        error: errorText.slice(0, 500),
        attempts
      };
    }
    const responsePayload = await response.json().catch(() => null) as { message_id?: string } | null;
    return {
      mode: 'cloud',
      channel: sourceChannel,
      to: recipientId,
      sent: true,
      attempts,
      provider_message_id: responsePayload?.message_id?.trim() || null,
      response: responsePayload
    };
  } catch (error) {
    return {
      mode: 'cloud',
      channel: sourceChannel,
      to: recipientId,
      sent: false,
      status: null,
      error: deliveryErrorMessage(error),
      attempts: config.CHANNEL_SEND_MAX_ATTEMPTS
    };
  }
}

function metaOutboundMode(): ChannelOutboundMode {
  if (process.env.SUNAAR_QA_OFFLINE === '1') return 'dry_run';
  if (config.META_SEND_MODE === 'cloud') return 'meta_cloud';
  return config.META_SEND_MODE;
}

function metaSourceChannel(object: string | undefined): Extract<SimulatedChannel, 'facebook' | 'instagram'> | null {
  if (object === 'page') return 'facebook';
  if (object === 'instagram') return 'instagram';
  return null;
}

function countMetaRawEvents(payload: unknown) {
  const body = payload as MetaPayload;
  let count = 0;
  for (const entry of body.entry ?? []) {
    count += entry.messaging?.length ?? 0;
  }
  return count;
}

function countMetaReceiptEvents(payload: unknown) {
  const body = payload as MetaPayload;
  let count = 0;
  for (const entry of body.entry ?? []) {
    for (const event of entry.messaging ?? []) {
      if (Array.isArray(event.delivery?.mids) && event.delivery.mids.length) count += 1;
    }
  }
  return count;
}

function extractMetaMessageText(event: Record<string, any>) {
  const text =
    event.message?.text ??
    event.message?.quick_reply?.title ??
    event.message?.quick_reply?.payload ??
    event.postback?.title ??
    event.postback?.payload ??
    '';
  return typeof text === 'string' ? text.trim() : '';
}

function extractMetaMessageId(event: Record<string, any>, senderId: string, recipientId: string | null, text: string) {
  const messageId = event.message?.mid ?? event.postback?.mid;
  if (typeof messageId === 'string' && messageId.trim()) return messageId.trim();

  const timestamp = typeof event.timestamp === 'number' || typeof event.timestamp === 'string' ? String(event.timestamp) : '';
  const digest = crypto
    .createHash('sha256')
    .update([senderId, recipientId ?? '', timestamp, text].join('|'))
    .digest('hex')
    .slice(0, 16);
  return `meta-fallback-${digest}`;
}

function isFailedCloudDelivery(outbound: unknown) {
  if (!outbound || typeof outbound !== 'object') return false;
  const result = outbound as { mode?: unknown; sent?: unknown };
  return result.mode === 'cloud' && result.sent !== true;
}

function isSuccessfulCloudDelivery(
  outbound: unknown
): outbound is { mode: 'cloud'; sent: true; provider_message_id: string | null } {
  if (!outbound || typeof outbound !== 'object') return false;
  const result = outbound as { mode?: unknown; sent?: unknown };
  return result.mode === 'cloud' && result.sent === true;
}

function deliveryFailureReason(outbound: unknown) {
  if (!outbound || typeof outbound !== 'object') return 'Unknown cloud delivery failure.';
  const result = outbound as { error?: unknown; status?: unknown };
  return typeof result.error === 'string' ? result.error : `Cloud delivery failed with status ${String(result.status ?? 'unknown')}.`;
}

function deliveryErrorMessage(error: unknown) {
  if (error instanceof Error && error.name === 'AbortError') return 'Cloud delivery timed out.';
  return (error instanceof Error ? error.message : String(error)).slice(0, 500);
}
