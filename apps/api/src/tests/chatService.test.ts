import { beforeEach, describe, expect, it, vi } from 'vitest';

const queryMock = vi.hoisted(() => vi.fn());
const answerWithRagMock = vi.hoisted(() => vi.fn());
const getSunaarLiveGoldRateMock = vi.hoisted(() => vi.fn());

vi.mock('../db.js', () => ({
  query: queryMock
}));

vi.mock('../services/ragService.js', () => ({
  answerWithRag: answerWithRagMock
}));

vi.mock('../services/liveGoldRateService.js', () => ({
  getSunaarLiveGoldRate: getSunaarLiveGoldRateMock
}));

type StoredMessage = {
  sessionId: string;
  role: string;
  content: string;
};

let sessions: Set<string>;
let messages: StoredMessage[];
let nextSessionId: number;
let nextMessageId: number;

function installChatQueryMock() {
  queryMock.mockImplementation(async (sql: string, params: unknown[] = []) => {
    if (/SELECT id FROM chat_sessions/i.test(sql)) {
      const sessionId = String(params[0]);
      const rows = sessions.has(sessionId) ? [{ id: sessionId }] : [];
      return { rows, rowCount: rows.length };
    }

    if (/INSERT INTO chat_sessions/i.test(sql)) {
      const id = `session-${nextSessionId++}`;
      sessions.add(id);
      return { rows: [{ id }], rowCount: 1 };
    }

    if (/SELECT role, content\s+FROM chat_messages/i.test(sql)) {
      const sessionId = String(params[0]);
      const rows = messages
        .filter((message) => message.sessionId === sessionId)
        .slice()
        .reverse()
        .slice(0, 4)
        .map(({ role, content }) => ({ role, content }));
      return { rows, rowCount: rows.length };
    }

    if (/INSERT INTO chat_messages/i.test(sql)) {
      messages.push({
        sessionId: String(params[0]),
        role: String(params[1]),
        content: String(params[2])
      });

      if (/RETURNING id/i.test(sql)) {
        return { rows: [{ id: `message-${nextMessageId++}` }], rowCount: 1 };
      }

      return { rows: [], rowCount: 1 };
    }

    throw new Error(`Unexpected query in chatService test: ${sql}`);
  });
}

describe('chat service public gold estimate follow-ups', () => {
  beforeEach(() => {
    sessions = new Set();
    messages = [];
    nextSessionId = 1;
    nextMessageId = 1;

    queryMock.mockReset();
    answerWithRagMock.mockReset();
    getSunaarLiveGoldRateMock.mockReset();
    installChatQueryMock();

    answerWithRagMock.mockResolvedValue({
      answer: 'RAG fallback',
      source_documents: [],
      confidence: 0.3,
      assumptions: []
    });

    getSunaarLiveGoldRateMock.mockResolvedValue({
      text: "Today's Gold Rate: Rs.93,500/- (10g) 22kt",
      sourceUrl: 'https://sunaarbystj.com/',
      fetchedAt: '2026-06-20T00:00:00.000Z',
      fromCache: false,
      stale: false
    });
  });

  it.each([
    ['aur 18kt mein?', '18kt', '76,500'],
    ['aur 14kt mein?', '14kt', '59,500']
  ])('reuses the prior 10g chain estimate for "%s"', async (followUp, purityText, expectedAmount) => {
    const { handleChat } = await import('../services/chatService.js');

    const initial = await handleChat({
      mode: 'public',
      message: '10 gram chain amount?'
    });
    const followUpAnswer = await handleChat({
      mode: 'public',
      sessionId: initial.sessionId,
      message: followUp
    });

    expect(initial.answer).toContain('10g 22kt gold jewellery');
    expect(followUpAnswer.sessionId).toBe(initial.sessionId);
    expect(followUpAnswer.answer).toContain(`10g ${purityText} sone ki jewellery`);
    expect(followUpAnswer.answer).toContain(expectedAmount);
    expect(followUpAnswer.answer).toContain('22kt rate');
    expect(followUpAnswer.answer).not.toContain(`rough adjusted ${purityText} gold rate`);
    expect(answerWithRagMock).not.toHaveBeenCalled();
  });

  it('keeps 24kt purity follow-ups on the manual confirmation route', async () => {
    const { handleChat } = await import('../services/chatService.js');

    const initial = await handleChat({
      mode: 'public',
      message: '5 gram chain ka rate'
    });
    const followUpAnswer = await handleChat({
      mode: 'public',
      sessionId: initial.sessionId,
      message: '24kt ka batao'
    });

    expect(initial.answer).toContain('5g 22kt sone ki jewellery');
    expect(followUpAnswer.sessionId).toBe(initial.sessionId);
    expect(followUpAnswer.answer).toContain('24kt sone ka rate');
    expect(followUpAnswer.answer).toContain('manual confirmation');
    expect(followUpAnswer.answer).toContain('+91 7028970289');
    expect(followUpAnswer.answer).not.toContain("Today's Gold Rate");
    expect(followUpAnswer.answer).not.toContain('rough pre-GST metal value');
    expect(answerWithRagMock).not.toHaveBeenCalled();
  });

  it.each([
    '6 gram white gold ka kitna',
    '60 gram silver ka kitna',
    '8.5 gram platinum gold ka kitna'
  ])('does not rewrite not-sold metal query "%s" into a gold estimate', async (message) => {
    const { handleChat } = await import('../services/chatService.js');

    const answer = await handleChat({
      mode: 'public',
      message
    });

    expect(answer.answer).toMatch(/offer nahi karta|does not offer/);
    expect(answer.answer).not.toContain('rough pre-GST metal value');
    expect(answer.answer).not.toContain('Rs.');
    expect(getSunaarLiveGoldRateMock).not.toHaveBeenCalled();
    expect(answerWithRagMock).not.toHaveBeenCalled();
  });

  it('treats a Chandigarh correction after broad showroom details as a branch-scoped follow-up', async () => {
    const { handleChat } = await import('../services/chatService.js');

    const initial = await handleChat({
      mode: 'public',
      message: 'Showroom details'
    });
    const followUpAnswer = await handleChat({
      mode: 'public',
      sessionId: initial.sessionId,
      message: 'I asked Chandigarh'
    });

    expect(initial.answer).toContain('Chandigarh showroom');
    expect(initial.answer).toContain('New Delhi Pitampura showroom');
    expect(followUpAnswer.sessionId).toBe(initial.sessionId);
    expect(followUpAnswer.answer).toContain('Chandigarh showroom');
    expect(followUpAnswer.answer).toContain('Sector 22D, SCF 22, Jewellery Market');
    expect(followUpAnswer.answer).toContain('+91 86997-77022');
    expect(followUpAnswer.answer).not.toContain('Sunaar showroom timings');
    expect(followUpAnswer.answer).not.toContain('10:30 AM');
    expect(followUpAnswer.answer).not.toContain('NAC Manimajra showroom');
    expect(followUpAnswer.answer).not.toContain('New Delhi');
    expect(answerWithRagMock).not.toHaveBeenCalled();
  });

  it('routes customer GST final-price questions through the public calculator', async () => {
    const { handleChat } = await import('../services/chatService.js');

    const answer = await handleChat({
      mode: 'public',
      message: 'GST ke sath 1.25 gram ka final'
    });

    expect(answer.answer).toContain('1.25g 22kt sone ki jewellery');
    expect(answer.answer).toContain('Rs.11,688');
    expect(answer.answer).toContain('GST');
    expect(answer.answer.toLowerCase()).not.toContain('private');
    expect(answerWithRagMock).not.toHaveBeenCalled();
  });

  it('keeps explicit 24kt with 750 gram on the manual confirmation route', async () => {
    const { handleChat } = await import('../services/chatService.js');

    const answer = await handleChat({
      mode: 'public',
      message: '750 gm 24kt jhumka ka price'
    });

    expect(answer.answer).toContain('24kt');
    expect(answer.answer).toContain('manual confirmation');
    expect(answer.answer).toContain('+91 7028970289');
    expect(answer.answer).not.toContain('18kt');
    expect(answer.answer).not.toContain('Rs.');
    expect(getSunaarLiveGoldRateMock).not.toHaveBeenCalled();
    expect(answerWithRagMock).not.toHaveBeenCalled();
  });
});
