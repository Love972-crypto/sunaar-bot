import { beforeEach, describe, expect, it, vi } from 'vitest';

const queryMock = vi.hoisted(() => vi.fn());
const answerWithRagMock = vi.hoisted(() => vi.fn());

vi.mock('../db.js', () => ({
  query: queryMock
}));

vi.mock('../services/ragService.js', () => ({
  answerWithRag: answerWithRagMock
}));

describe('internal chat session ownership', () => {
  beforeEach(() => {
    queryMock.mockReset();
    answerWithRagMock.mockReset();
  });

  it('rejects writes to an internal session that is not owned by the authenticated user', async () => {
    queryMock.mockImplementation(async (sql: string) => {
      if (/SELECT id FROM chat_sessions/i.test(sql)) {
        expect(sql).toMatch(/user_id = \$3/i);
        return { rows: [], rowCount: 0 };
      }
      throw new Error(`Unexpected query after failed ownership check: ${sql}`);
    });

    const { handleChat } = await import('../services/chatService.js');

    await expect(
      handleChat({
        message: 'internal question',
        mode: 'internal',
        sessionId: 'session-owned-by-someone-else',
        user: {
          id: 'user-2',
          email: 'user2@example.com',
          fullName: 'User Two',
          role: 'manager',
          accessRank: 2
        }
      })
    ).rejects.toMatchObject({ statusCode: 404, code: 'CHAT_SESSION_NOT_FOUND' });
    expect(answerWithRagMock).not.toHaveBeenCalled();
  });
});
