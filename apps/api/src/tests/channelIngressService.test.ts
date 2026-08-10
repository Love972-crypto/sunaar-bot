import { beforeEach, describe, expect, it, vi } from 'vitest';

const queryMock = vi.hoisted(() => vi.fn());
const handleChatMock = vi.hoisted(() => vi.fn());

vi.mock('../db.js', () => ({
  query: queryMock
}));

vi.mock('../services/chatService.js', () => ({
  handleChat: handleChatMock,
  publicResponse: (answer: any) => ({
    sessionId: answer.sessionId,
    messageId: answer.messageId,
    answer: answer.answer,
    customer_language: answer.customer_language,
    response_language: answer.response_language
  })
}));

describe('channel ingress service', () => {
  beforeEach(() => {
    queryMock.mockReset();
    handleChatMock.mockReset();
    handleChatMock.mockResolvedValue({
      sessionId: 'session-1',
      messageId: 'message-1',
      answer: 'Saved lead',
      source_documents: [],
      confidence: 0.95,
      assumptions: [],
      customer_language: 'pa',
      response_language: 'pa'
    });
  });

  it('normalizes simulated channel payloads', async () => {
    const { normalizeSimulatedChannelMessage } = await import('../services/channelIngressService.js');

    expect(
      normalizeSimulatedChannelMessage({
        source_channel: 'whatsapp',
        text: '  call me  ',
        external_thread_id: '  wa-thread  ',
        external_message_id: '',
        external_sender_id: '  customer-1  '
      })
    ).toMatchObject({
      source_channel: 'whatsapp',
      text: 'call me',
      external_thread_id: 'wa-thread',
      external_message_id: null,
      external_sender_id: 'customer-1'
    });
  });

  it('maps a new simulated WhatsApp thread to a chat session and returns a simulated outbound reply', async () => {
    queryMock
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 });
    const { getChannelAnswerDiagnostics, handleSimulatedChannelMessage } = await import(
      '../services/channelIngressService.js'
    );

    const result = await handleSimulatedChannelMessage({
      source_channel: 'whatsapp',
      text: 'sona da rate daso',
      external_thread_id: 'wa-thread-1',
      external_message_id: 'wa-msg-1',
      external_sender_id: 'customer-1',
      raw_payload: { object: 'whatsapp_business_account' }
    });

    expect(handleChatMock).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'sona da rate daso',
        mode: 'public',
        sessionId: undefined,
        channelContext: expect.objectContaining({
          sourceChannel: 'whatsapp',
          externalThreadId: 'wa-thread-1',
          externalMessageId: 'wa-msg-1',
          externalSenderId: 'customer-1'
        })
      })
    );
    expect(queryMock).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO channel_threads'), [
      'whatsapp',
      'wa-thread-1',
      'customer-1',
      'session-1'
    ]);
    expect(queryMock).toHaveBeenCalledWith(expect.stringContaining('reply_payload = $2'), [
      'session-1',
      expect.stringContaining('Saved lead'),
      'processed',
      'not_required',
      'whatsapp',
      'wa-msg-1'
    ]);
    expect(result).toMatchObject({
      source_channel: 'whatsapp',
      external_thread_id: 'wa-thread-1',
      outbound_mode: 'simulated',
      reply: {
        answer: 'Saved lead',
        customer_language: 'pa',
        response_language: 'pa'
      }
    });
    expect(getChannelAnswerDiagnostics(result)).toMatchObject({ confidence: 0.95, answer: 'Saved lead' });
    expect(JSON.stringify(result)).not.toContain('confidence');
  });

  it('reuses an existing channel thread chat session', async () => {
    queryMock.mockResolvedValueOnce({ rows: [{ chat_session_id: 'session-existing' }], rowCount: 1 });
    const { handleSimulatedChannelMessage } = await import('../services/channelIngressService.js');

    await handleSimulatedChannelMessage({
      source_channel: 'instagram',
      text: 'price?',
      external_thread_id: 'ig-thread-1'
    });

    expect(handleChatMock).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: 'session-existing',
        channelContext: expect.objectContaining({ sourceChannel: 'instagram' })
      })
    );
    expect(queryMock).toHaveBeenCalledTimes(1);
  });

  it('ignores duplicate channel message ids before calling the bot again', async () => {
    queryMock
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({
        rows: [{ status: 'processed', reply_payload: null, chat_session_id: 'session-1', updated_at: '2026-07-15 10:00:00' }],
        rowCount: 1
      })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 });
    const { handleSimulatedChannelMessage } = await import('../services/channelIngressService.js');

    const result = await handleSimulatedChannelMessage({
      source_channel: 'whatsapp',
      text: 'price?',
      external_thread_id: 'wa-thread-dup',
      external_message_id: 'wa-msg-dup',
      external_sender_id: 'customer-dup'
    });

    expect(handleChatMock).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      source_channel: 'whatsapp',
      external_thread_id: 'wa-thread-dup',
      outbound_mode: 'duplicate_ignored',
      duplicate: true,
      reply: null
    });
  });

  it('marks failed channel events retryable instead of permanently ignoring them', async () => {
    const failure = new Error('temporary bot failure');
    handleChatMock.mockRejectedValueOnce(failure);
    queryMock
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 });
    const { handleSimulatedChannelMessage } = await import('../services/channelIngressService.js');

    await expect(
      handleSimulatedChannelMessage({
        source_channel: 'whatsapp',
        text: 'price?',
        external_thread_id: 'wa-thread-retry',
        external_message_id: 'wa-msg-retry',
        external_sender_id: 'customer-retry'
      })
    ).rejects.toThrow('temporary bot failure');

    expect(queryMock).toHaveBeenLastCalledWith(expect.stringContaining('SET status = $1'), [
      'failed',
      'whatsapp',
      'wa-msg-retry'
    ]);
  });

  it('reprocesses a previously failed channel event on webhook retry', async () => {
    queryMock
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({
        rows: [{ status: 'failed', reply_payload: null, chat_session_id: null, updated_at: '2026-07-15 10:00:00' }],
        rowCount: 1
      })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 });
    const { handleSimulatedChannelMessage } = await import('../services/channelIngressService.js');

    const result = await handleSimulatedChannelMessage({
      source_channel: 'whatsapp',
      text: 'price?',
      external_thread_id: 'wa-thread-retry',
      external_message_id: 'wa-msg-retry',
      external_sender_id: 'customer-retry'
    });

    expect(handleChatMock).toHaveBeenCalledOnce();
    expect(queryMock).toHaveBeenNthCalledWith(3, expect.stringContaining("status = 'failed'"), [
      'processing',
      'wa-thread-retry',
      'customer-retry',
      'whatsapp',
      'wa-msg-retry',
      '-300 seconds'
    ]);
    expect(result).toMatchObject({ duplicate: false, reply: { answer: 'Saved lead' } });
  });

  it('replays a stored reply after delivery failure without duplicating chat side effects', async () => {
    const storedReply = JSON.stringify({
      sessionId: 'session-stored',
      messageId: 'message-stored',
      answer: 'Stored safe reply',
      customer_language: 'hi',
      response_language: 'hi'
    });
    queryMock
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({
        rows: [
          {
            status: 'delivery_failed',
            reply_payload: storedReply,
            chat_session_id: 'session-stored',
            updated_at: '2026-07-15 10:00:00'
          }
        ],
        rowCount: 1
      })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 });
    const { handleChannelMessage } = await import('../services/channelIngressService.js');

    const result = await handleChannelMessage(
      {
        source_channel: 'whatsapp',
        text: 'price?',
        external_thread_id: 'wa-thread-replay',
        external_message_id: 'wa-msg-replay',
        external_sender_id: 'customer-replay'
      },
      { outboundMode: 'whatsapp_cloud' }
    );

    expect(handleChatMock).not.toHaveBeenCalled();
    expect(result).toMatchObject({ replayed: true, duplicate: false, reply: { answer: 'Stored safe reply' } });
  });

  it('persists signed provider provenance separately for inbound events and delivery receipts', async () => {
    queryMock
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 });
    const { handleChannelMessage, recordChannelDeliveryReceipt } = await import('../services/channelIngressService.js');
    const providerEvidence = {
      provenance: 'provider_webhook' as const,
      signatureVerified: true,
      payloadSha256: 'a'.repeat(64)
    };

    await handleChannelMessage(
      {
        source_channel: 'whatsapp',
        text: 'gold rate',
        external_thread_id: 'provider-thread-1',
        external_message_id: 'wamid.provider.inbound.1',
        external_sender_id: '917000000001'
      },
      { outboundMode: 'whatsapp_cloud', providerEvidence }
    );

    const [insertSql, insertParams] = queryMock.mock.calls[0];
    expect(insertSql).toContain('inbound_provenance');
    expect(insertSql).toContain('inbound_signature_verified');
    expect(insertParams).toEqual([
      'whatsapp',
      'wamid.provider.inbound.1',
      'provider-thread-1',
      '917000000001',
      'processing',
      'provider_webhook',
      true,
      'a'.repeat(64)
    ]);

    queryMock.mockClear();
    queryMock.mockResolvedValueOnce({ rows: [], rowCount: 1 });
    await recordChannelDeliveryReceipt('whatsapp', 'wamid.provider.outbound.1', 'delivered', { status: 'delivered' }, {
      ...providerEvidence,
      payloadSha256: 'b'.repeat(64)
    });

    const [receiptSql, receiptParams] = queryMock.mock.calls[0];
    expect(receiptSql).toContain('delivery_signature_verified');
    expect(receiptSql).toContain('delivery_payload_sha256');
    expect(receiptParams).toEqual([
      'delivered',
      JSON.stringify({ status: 'delivered' }),
      true,
      'b'.repeat(64),
      'whatsapp',
      'wamid.provider.outbound.1'
    ]);
  });

  it('serializes simultaneous first messages for one external thread onto a single chat session', async () => {
    let mappedSession: string | undefined;
    queryMock.mockImplementation(async (sql: string, params: unknown[]) => {
      if (sql.includes('SELECT chat_session_id')) {
        return mappedSession
          ? { rows: [{ chat_session_id: mappedSession }], rowCount: 1 }
          : { rows: [], rowCount: 0 };
      }
      if (sql.includes('INSERT INTO channel_threads')) {
        mappedSession = String(params[3]);
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    });
    handleChatMock.mockImplementation(async (input: { sessionId?: string }) => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return {
        sessionId: input.sessionId ?? 'shared-session',
        messageId: `message-${handleChatMock.mock.calls.length}`,
        answer: 'Thread-safe reply',
        source_documents: [],
        confidence: 0.95,
        assumptions: [],
        customer_language: 'en',
        response_language: 'en'
      };
    });
    const { handleSimulatedChannelMessage } = await import('../services/channelIngressService.js');

    await Promise.all([
      handleSimulatedChannelMessage({
        source_channel: 'instagram',
        text: 'first message',
        external_thread_id: 'same-thread'
      }),
      handleSimulatedChannelMessage({
        source_channel: 'instagram',
        text: 'second message',
        external_thread_id: 'same-thread'
      })
    ]);

    expect(handleChatMock).toHaveBeenCalledTimes(2);
    expect(handleChatMock.mock.calls[0][0].sessionId).toBeUndefined();
    expect(handleChatMock.mock.calls[1][0].sessionId).toBe('shared-session');
    expect(mappedSession).toBe('shared-session');
  });
});
