import { describe, expect, it, vi } from 'vitest';
import { fetchWithBoundedRetry } from '../services/channelDeliveryService.js';

describe('channel delivery service', () => {
  it('retries transient provider responses and returns the successful attempt', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('temporary', { status: 503 }))
      .mockResolvedValueOnce(new Response('{"ok":true}', { status: 200 }));

    const result = await fetchWithBoundedRetry(
      'https://graph.facebook.com/test',
      { method: 'POST' },
      { maxAttempts: 2, retryDelayMs: 0, timeoutMs: 1000, fetchImpl }
    );

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(result.response.status).toBe(200);
    expect(result.attempts).toBe(2);
  });

  it('aborts a stuck provider request instead of hanging silently', async () => {
    const fetchImpl = vi.fn<typeof fetch>((_input, init) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
      });
    });

    await expect(
      fetchWithBoundedRetry(
        'https://graph.facebook.com/test',
        { method: 'POST' },
        { maxAttempts: 1, retryDelayMs: 0, timeoutMs: 10, fetchImpl }
      )
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });
});
