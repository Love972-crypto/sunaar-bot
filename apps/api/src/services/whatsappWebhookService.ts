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
  type ChannelOutboundMode
} from './channelIngressService.js';

type WhatsAppPayload = {
  entry?: Array<{
    changes?: Array<{
      value?: {
        contacts?: Array<{ profile?: { name?: string }; wa_id?: string }>;
        messages?: Array<Record<string, any>>;
        statuses?: Array<Record<string, any>>;
      };
    }>;
  }>;
};

export type WhatsAppInboundMessage = {
  from: string;
  messageId: string;
  text: string;
  senderName: string | null;
  raw: Record<string, unknown>;
};

export type WhatsAppDeliveryReceipt = {
  providerMessageId: string;
  status: string;
  raw: Record<string, unknown>;
};

export function extractWhatsAppInboundMessages(payload: unknown): WhatsAppInboundMessage[] {
  const body = payload as WhatsAppPayload;
  const messages: WhatsAppInboundMessage[] = [];
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      if (!value?.messages?.length) continue;
      const contactByWaId = new Map(
        (value.contacts ?? []).map((contact) => [contact.wa_id, contact.profile?.name?.trim() || null])
      );
      for (const message of value.messages) {
        const from = typeof message.from === 'string' ? message.from.trim() : '';
        const messageId = typeof message.id === 'string' ? message.id.trim() : '';
        const text = extractWhatsAppMessageText(message);
        if (!from || !messageId || !text) continue;
        messages.push({
          from,
          messageId,
          text,
          senderName: contactByWaId.get(from) ?? null,
          raw: message
        });
      }
    }
  }
  return messages;
}

export function extractWhatsAppDeliveryReceipts(payload: unknown): WhatsAppDeliveryReceipt[] {
  const body = payload as WhatsAppPayload;
  const receipts: WhatsAppDeliveryReceipt[] = [];
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const status of change.value?.statuses ?? []) {
        const providerMessageId = typeof status.id === 'string' ? status.id.trim() : '';
        const deliveryStatus = typeof status.status === 'string' ? status.status.trim().toLowerCase() : '';
        if (!providerMessageId || !deliveryStatus) continue;
        receipts.push({ providerMessageId, status: deliveryStatus, raw: status });
      }
    }
  }
  return receipts;
}

export function verifyWhatsAppSignature(rawBody: string, signatureHeader: string | undefined) {
  if (!config.WHATSAPP_APP_SECRET) {
    if (
      config.NODE_ENV !== 'production' &&
      process.env.SUNAAR_UNSAFE_ALLOW_UNSIGNED_WEBHOOKS === '1'
    ) {
      return true;
    }
    throw new AppError(503, 'WhatsApp app secret is not configured.', 'WHATSAPP_APP_SECRET_MISSING');
  }
  if (!signatureHeader?.startsWith('sha256=')) {
    throw new AppError(401, 'Invalid WhatsApp webhook signature.', 'WHATSAPP_SIGNATURE_INVALID');
  }
  const expected = `sha256=${crypto.createHmac('sha256', config.WHATSAPP_APP_SECRET).update(rawBody).digest('hex')}`;
  const left = Buffer.from(signatureHeader);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) {
    throw new AppError(401, 'Invalid WhatsApp webhook signature.', 'WHATSAPP_SIGNATURE_INVALID');
  }
  return true;
}

export async function handleWhatsAppWebhookPayload(
  payload: unknown,
  options: { providerEvidence?: ChannelProviderEvidence } = {}
) {
  const inbound = extractWhatsAppInboundMessages(payload);
  const deliveryReceipts = extractWhatsAppDeliveryReceipts(payload);
  const rawMessageCount = countWhatsAppRawMessages(payload);
  for (const receipt of deliveryReceipts) {
    await recordChannelDeliveryReceipt(
      'whatsapp',
      receipt.providerMessageId,
      receipt.status,
      receipt.raw,
      options.providerEvidence
    );
  }
  const results: Array<{
    from: string;
    message_id: string;
    duplicate: boolean | undefined;
    outbound: Awaited<ReturnType<typeof sendWhatsAppText>> | null;
    delivery_failed: boolean;
    error: string | null;
  }> = [];
  const failures: Array<{
    from: string;
    message_id: string;
    stage: 'processing' | 'outbound_delivery';
    code: 'WHATSAPP_EVENT_FAILED' | 'WHATSAPP_DELIVERY_FAILED';
    error: string;
  }> = [];
  for (const message of inbound) {
    const verifiedSender = verifiedWhatsAppSender(message);
    const eventInput = {
      source_channel: 'whatsapp' as const,
      text: whatsappIngressText(message, verifiedSender),
      external_thread_id: message.from,
      external_message_id: message.messageId,
      external_sender_id: message.from,
      raw_payload: {
        verifiedSender,
        originalText: message.text,
        message: message.raw
      }
    };
    let duplicate: boolean | undefined;
    let outbound: Awaited<ReturnType<typeof sendWhatsAppText>> | null = null;
    try {
      const channelResult = await handleChannelMessage(
        eventInput,
        { outboundMode: whatsappOutboundMode(), providerEvidence: options.providerEvidence }
      );
      duplicate = channelResult.duplicate;
      const deliveryClaimed =
        channelResult.reply && !channelResult.duplicate && channelResult.outbound_mode === 'whatsapp_cloud'
          ? await claimChannelEventDelivery(eventInput)
          : true;
      outbound =
        channelResult.reply && !channelResult.duplicate && deliveryClaimed
          ? await sendWhatsAppText(message.from, String(channelResult.reply.answer ?? ''))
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
          from: message.from,
          message_id: message.messageId,
          stage: 'outbound_delivery',
          code: 'WHATSAPP_DELIVERY_FAILED',
          error
        });
        results.push({
          from: message.from,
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
        from: message.from,
        message_id: message.messageId,
        duplicate,
        outbound,
        delivery_failed: false,
        error: null
      });
    } catch (error) {
      const messageError = deliveryErrorMessage(error);
      failures.push({
        from: message.from,
        message_id: message.messageId,
        stage: 'processing',
        code: 'WHATSAPP_EVENT_FAILED',
        error: messageError
      });
      results.push({
        from: message.from,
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
    ignored: Math.max(0, rawMessageCount - results.length - deliveryReceipts.length),
    failures,
    results
  };
}

export async function sendWhatsAppText(to: string, text: string) {
  const body = text.trim().slice(0, 4000);
  if (!body) return { mode: 'disabled', skipped_reason: 'empty_reply' };
  if (process.env.SUNAAR_QA_OFFLINE === '1') {
    return { mode: 'dry_run', to, text: body, skipped_reason: 'qa_offline' };
  }
  if (config.WHATSAPP_SEND_MODE !== 'cloud') {
    return { mode: config.WHATSAPP_SEND_MODE, to, text: body };
  }
  if (!config.WHATSAPP_ACCESS_TOKEN || !config.WHATSAPP_PHONE_NUMBER_ID) {
    return { mode: 'cloud', to, sent: false, status: null, error: 'cloud_credentials_missing', attempts: 0 };
  }

  try {
    const { response, attempts } = await fetchWithBoundedRetry(
      `https://graph.facebook.com/${config.WHATSAPP_GRAPH_API_VERSION}/${config.WHATSAPP_PHONE_NUMBER_ID}/messages`,
      {
      method: 'POST',
      headers: {
        authorization: `Bearer ${config.WHATSAPP_ACCESS_TOKEN}`,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'text',
        text: {
          preview_url: false,
          body
        }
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
      return { mode: 'cloud', to, sent: false, status: response.status, error: errorText.slice(0, 500), attempts };
    }
    const responsePayload = await response.json().catch(() => null) as { messages?: Array<{ id?: string }> } | null;
    return {
      mode: 'cloud',
      to,
      sent: true,
      attempts,
      provider_message_id: responsePayload?.messages?.[0]?.id?.trim() || null,
      response: responsePayload
    };
  } catch (error) {
    return {
      mode: 'cloud',
      to,
      sent: false,
      status: null,
      error: deliveryErrorMessage(error),
      attempts: config.CHANNEL_SEND_MAX_ATTEMPTS
    };
  }
}

function whatsappOutboundMode(): ChannelOutboundMode {
  if (process.env.SUNAAR_QA_OFFLINE === '1') return 'dry_run';
  if (config.WHATSAPP_SEND_MODE === 'cloud') return 'whatsapp_cloud';
  return config.WHATSAPP_SEND_MODE;
}

function countWhatsAppRawMessages(payload: unknown) {
  const body = payload as WhatsAppPayload;
  let count = 0;
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      count += (change.value?.messages?.length ?? 0) + (change.value?.statuses?.length ?? 0);
    }
  }
  return count;
}

function extractWhatsAppMessageText(message: Record<string, any>) {
  const text =
    message.text?.body ??
    message.image?.caption ??
    message.document?.caption ??
    message.button?.text ??
    message.interactive?.button_reply?.title ??
    message.interactive?.list_reply?.title ??
    '';
  return typeof text === 'string' ? text.trim() : '';
}

function verifiedWhatsAppSender(message: WhatsAppInboundMessage) {
  const digits = message.from.replace(/\D/g, '');
  const phone =
    digits.length === 12 && digits.startsWith('91')
      ? `+91 ${digits.slice(2)}`
      : digits.length === 10
        ? digits
        : null;
  const profileName =
    message.senderName
      ?.normalize('NFKC')
      .replace(/[^\p{L}\p{M} .'-]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80) || null;
  return {
    phone,
    profileName,
    source: 'whatsapp_provider' as const
  };
}

function whatsappIngressText(
  message: WhatsAppInboundMessage,
  verifiedSender: ReturnType<typeof verifiedWhatsAppSender>
) {
  if (!isWhatsAppLeadContext(message.text)) return message.text;
  const identity = [
    verifiedSender.profileName ? `My name is ${verifiedSender.profileName}.` : '',
    verifiedSender.phone ? `Phone ${verifiedSender.phone}.` : ''
  ].filter(Boolean);
  return identity.length ? `${identity.join(' ')}\n${message.text}` : message.text;
}

function isWhatsAppLeadContext(text: string) {
  const normalized = text
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, ' ')
    .toLowerCase();
  return /\b(callback|call me|mujhe call|call karo|call karwa|contact me|appointment|book(?:ing)?|visit|complaint|escalat(?:e|ion)|manager|urgent|enquiry|inquiry|interested|chahiye|chahta|chahti|kharid(?:na|ni)?|buy|order)\b/.test(
    normalized
  );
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
