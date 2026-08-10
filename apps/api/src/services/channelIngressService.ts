import { query } from '../db.js';
import { config } from '../config.js';
import { handleChat, publicResponse, type ChatChannelContext, type LeadSourceChannel } from './chatService.js';
import type { RagAnswer } from '../types.js';

export type SimulatedChannel = Extract<LeadSourceChannel, 'whatsapp' | 'facebook' | 'instagram'>;

export interface SimulatedChannelMessageInput {
  source_channel: SimulatedChannel;
  text: string;
  external_thread_id: string;
  external_message_id?: string | null;
  external_sender_id?: string | null;
  raw_payload?: unknown;
}

export type ChannelOutboundMode =
  | 'simulated'
  | 'whatsapp_cloud'
  | 'meta_cloud'
  | 'dry_run'
  | 'disabled'
  | 'duplicate_ignored';

export type ChannelProviderEvidence = {
  provenance: 'provider_webhook' | 'synthetic_probe';
  signatureVerified: boolean;
  payloadSha256: string;
};

// Internal QA can inspect the full answer without placing diagnostics on the JSON wire payload.
const channelAnswerDiagnostics: unique symbol = Symbol('channelAnswerDiagnostics');
type ChannelPublicReply = ReturnType<typeof publicResponse>;
type ChannelEventRegistration =
  | { kind: 'new' }
  | { kind: 'duplicate' }
  | { kind: 'replay'; reply: ChannelPublicReply; chatSessionId: string | null };
const channelThreadTails = new Map<string, Promise<void>>();

export function getChannelAnswerDiagnostics(result: object): (RagAnswer & { sessionId: string; messageId: string }) | null {
  return (result as { [channelAnswerDiagnostics]?: RagAnswer & { sessionId: string; messageId: string } })[
    channelAnswerDiagnostics
  ] ?? null;
}

export function normalizeSimulatedChannelMessage(input: SimulatedChannelMessageInput): SimulatedChannelMessageInput {
  return {
    source_channel: input.source_channel,
    text: input.text.trim(),
    external_thread_id: input.external_thread_id.trim(),
    external_message_id: input.external_message_id?.trim() || null,
    external_sender_id: input.external_sender_id?.trim() || null,
    raw_payload: input.raw_payload ?? null
  };
}

export async function handleSimulatedChannelMessage(input: SimulatedChannelMessageInput) {
  return handleChannelMessage(input, { outboundMode: 'simulated' });
}

export async function handleChannelMessage(
  input: SimulatedChannelMessageInput,
  options: { outboundMode: ChannelOutboundMode; providerEvidence?: ChannelProviderEvidence }
) {
  const normalized = normalizeSimulatedChannelMessage(input);
  const registration = await registerChannelEvent(normalized, options.providerEvidence);
  if (registration.kind === 'duplicate') {
    return {
      source_channel: normalized.source_channel,
      external_thread_id: normalized.external_thread_id,
      outbound_mode: 'duplicate_ignored' as ChannelOutboundMode,
      duplicate: true,
      reply: null
    };
  }
  if (registration.kind === 'replay') {
    return {
      source_channel: normalized.source_channel,
      external_thread_id: normalized.external_thread_id,
      outbound_mode: options.outboundMode,
      duplicate: false,
      replayed: true,
      reply: registration.reply
    };
  }

  const threadKey = `${normalized.source_channel}:${normalized.external_thread_id}`;
  return withChannelThreadLock(threadKey, async () => {
    try {
      const existingThread = await query<{ chat_session_id: string }>(
        `SELECT chat_session_id
         FROM channel_threads
         WHERE source_channel = $1 AND external_thread_id = $2
         LIMIT 1`,
        [normalized.source_channel, normalized.external_thread_id]
      );
      const channelContext: ChatChannelContext = {
        sourceChannel: normalized.source_channel,
        externalThreadId: normalized.external_thread_id,
        externalMessageId: normalized.external_message_id,
        externalSenderId: normalized.external_sender_id,
        channelPayload: normalized.raw_payload
      };

      const answer = await handleChat({
        message: normalized.text,
        mode: 'public',
        sessionId: existingThread.rows[0]?.chat_session_id,
        channelContext
      });

      if (!existingThread.rows[0]) {
        await query(
          `INSERT INTO channel_threads(source_channel, external_thread_id, external_sender_id, chat_session_id)
           VALUES ($1,$2,$3,$4)
           ON CONFLICT(source_channel, external_thread_id) DO UPDATE SET
             external_sender_id = excluded.external_sender_id,
             chat_session_id = excluded.chat_session_id,
             updated_at = datetime('now')`,
          [normalized.source_channel, normalized.external_thread_id, normalized.external_sender_id, answer.sessionId]
        );
      }
      const reply = publicResponse(answer);
      const requiresCloudDelivery = options.outboundMode === 'whatsapp_cloud' || options.outboundMode === 'meta_cloud';
      await markChannelEventReplyReady(normalized, answer.sessionId, reply, requiresCloudDelivery);

      return {
        source_channel: normalized.source_channel,
        external_thread_id: normalized.external_thread_id,
        outbound_mode: options.outboundMode,
        duplicate: false,
        replayed: false,
        reply,
        [channelAnswerDiagnostics]: answer
      };
    } catch (error) {
      await markChannelEventFailed(normalized).catch(() => undefined);
      throw error;
    }
  });
}

async function registerChannelEvent(
  input: SimulatedChannelMessageInput,
  providerEvidence?: ChannelProviderEvidence
): Promise<ChannelEventRegistration> {
  if (!input.external_message_id) return { kind: 'new' };
  const evidence = normalizeProviderEvidence(providerEvidence);
  const result = await query(
    `INSERT OR IGNORE INTO channel_events(
       source_channel, external_message_id, external_thread_id, external_sender_id, status,
       inbound_provenance, inbound_signature_verified, inbound_payload_sha256
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      input.source_channel,
      input.external_message_id,
      input.external_thread_id,
      input.external_sender_id ?? null,
      'processing',
      evidence.provenance,
      evidence.signatureVerified,
      evidence.payloadSha256
    ]
  );
  if (result.rowCount > 0) return { kind: 'new' };

  const existing = await query<{ status: string; reply_payload: string | null; chat_session_id: string | null; updated_at: string }>(
    `SELECT status, reply_payload, chat_session_id, updated_at
     FROM channel_events
     WHERE source_channel = $1 AND external_message_id = $2
     LIMIT 1`,
    [input.source_channel, input.external_message_id]
  );
  const event = existing.rows[0];
  const storedReply = parseStoredReply(event?.reply_payload);
  const staleBefore = Date.now() - config.CHANNEL_EVENT_STALE_AFTER_SECONDS * 1000;
  const eventUpdatedAt = event?.updated_at ? Date.parse(`${event.updated_at.replace(' ', 'T')}Z`) : Number.NaN;
  const staleDelivery = event?.status === 'sending' && Number.isFinite(eventUpdatedAt) && eventUpdatedAt <= staleBefore;
  if (storedReply && (event?.status === 'reply_ready' || event?.status === 'delivery_failed' || staleDelivery)) {
    await query(
      `UPDATE channel_events
       SET status = 'reply_ready', outbound_status = 'pending', last_error = NULL, updated_at = datetime('now')
       WHERE source_channel = $1 AND external_message_id = $2`,
      [input.source_channel, input.external_message_id]
    );
    return { kind: 'replay', reply: storedReply, chatSessionId: event.chat_session_id };
  }

  const reclaimed = await query(
    `UPDATE channel_events
     SET status = $1, external_thread_id = $2, external_sender_id = $3, updated_at = datetime('now')
     WHERE source_channel = $4
       AND external_message_id = $5
       AND (
         status = 'failed'
         OR (status = 'processing' AND updated_at <= datetime('now', $6))
       )`,
    [
      'processing',
      input.external_thread_id,
      input.external_sender_id ?? null,
      input.source_channel,
      input.external_message_id,
      `-${config.CHANNEL_EVENT_STALE_AFTER_SECONDS} seconds`
    ]
  );
  return reclaimed.rowCount > 0 ? { kind: 'new' } : { kind: 'duplicate' };
}

async function markChannelEventReplyReady(
  input: SimulatedChannelMessageInput,
  chatSessionId: string,
  reply: ChannelPublicReply,
  requiresCloudDelivery: boolean
) {
  if (!input.external_message_id) return;
  await query(
    `UPDATE channel_events
     SET chat_session_id = $1,
         reply_payload = $2,
         status = $3,
         outbound_status = $4,
         processed_at = datetime('now'),
         updated_at = datetime('now')
     WHERE source_channel = $5 AND external_message_id = $6`,
    [
      chatSessionId,
      JSON.stringify(reply),
      requiresCloudDelivery ? 'reply_ready' : 'processed',
      requiresCloudDelivery ? 'pending' : 'not_required',
      input.source_channel,
      input.external_message_id
    ]
  );
}

export async function claimChannelEventDelivery(input: SimulatedChannelMessageInput) {
  if (!input.external_message_id) return true;
  const result = await query(
    `UPDATE channel_events
     SET status = 'sending', outbound_status = 'sending', outbound_attempts = outbound_attempts + 1,
         updated_at = datetime('now')
     WHERE source_channel = $1 AND external_message_id = $2 AND status = 'reply_ready'`,
    [input.source_channel, input.external_message_id]
  );
  return result.rowCount > 0;
}

export async function markChannelEventSent(input: SimulatedChannelMessageInput, providerMessageId: string | null) {
  if (!input.external_message_id) return;
  await query(
    `UPDATE channel_events
     SET status = 'sent', outbound_status = 'accepted', provider_message_id = $1, last_error = NULL,
         updated_at = datetime('now')
     WHERE source_channel = $2 AND external_message_id = $3`,
    [providerMessageId, input.source_channel, input.external_message_id]
  );
}

export async function markChannelEventDeliveryFailed(input: SimulatedChannelMessageInput, error: string) {
  if (!input.external_message_id) return;
  await query(
    `UPDATE channel_events
     SET status = 'delivery_failed', outbound_status = 'failed', last_error = $1, updated_at = datetime('now')
     WHERE source_channel = $2 AND external_message_id = $3`,
    [error.slice(0, 500), input.source_channel, input.external_message_id]
  );
}

export async function recordChannelDeliveryReceipt(
  sourceChannel: SimulatedChannel,
  providerMessageId: string,
  status: string,
  payload: unknown,
  providerEvidence?: ChannelProviderEvidence
) {
  const normalizedStatus = ['sent', 'delivered', 'read', 'failed'].includes(status) ? status : 'unknown';
  const evidence = normalizeProviderEvidence(providerEvidence);
  await query(
    `UPDATE channel_events
     SET delivery_status = $1,
         status = CASE WHEN $1 = 'failed' THEN 'delivery_failed' WHEN $1 IN ('delivered','read') THEN 'delivered' ELSE status END,
         outbound_status = CASE WHEN $1 = 'failed' THEN 'failed' WHEN $1 IN ('delivered','read') THEN 'delivered' ELSE outbound_status END,
         last_error = CASE WHEN $1 = 'failed' THEN 'Provider delivery receipt reported failure.' ELSE last_error END,
         delivered_at = CASE WHEN $1 IN ('delivered','read') THEN datetime('now') ELSE delivered_at END,
         delivery_payload = $2,
         delivery_signature_verified = CASE WHEN $3 = true THEN true ELSE delivery_signature_verified END,
         delivery_payload_sha256 = CASE WHEN $3 = true THEN $4 ELSE delivery_payload_sha256 END,
         updated_at = datetime('now')
     WHERE source_channel = $5 AND provider_message_id = $6`,
    [
      normalizedStatus,
      JSON.stringify(payload ?? null),
      evidence.signatureVerified,
      evidence.payloadSha256,
      sourceChannel,
      providerMessageId
    ]
  );
}

export async function markChannelEventFailed(input: SimulatedChannelMessageInput) {
  if (!input.external_message_id) return;
  await query(
    `UPDATE channel_events
     SET status = $1, updated_at = datetime('now')
     WHERE source_channel = $2 AND external_message_id = $3`,
    ['failed', input.source_channel, input.external_message_id]
  );
}

function parseStoredReply(value: string | null | undefined): ChannelPublicReply | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as ChannelPublicReply;
    return parsed && typeof parsed === 'object' && typeof parsed.answer === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

async function withChannelThreadLock<T>(key: string, operation: () => Promise<T>) {
  const previous = channelThreadTails.get(key) ?? Promise.resolve();
  const result = previous.catch(() => undefined).then(operation);
  const tail = result.then(
    () => undefined,
    () => undefined
  );
  channelThreadTails.set(key, tail);
  try {
    return await result;
  } finally {
    if (channelThreadTails.get(key) === tail) channelThreadTails.delete(key);
  }
}

function normalizeProviderEvidence(evidence?: ChannelProviderEvidence) {
  const signatureVerified = evidence?.signatureVerified === true && /^[a-f0-9]{64}$/i.test(evidence.payloadSha256);
  return {
    provenance: signatureVerified ? evidence!.provenance : 'unknown',
    signatureVerified,
    payloadSha256: signatureVerified ? evidence!.payloadSha256.toLowerCase() : null
  };
}
