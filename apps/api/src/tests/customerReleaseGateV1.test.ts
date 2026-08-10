import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  conversationCases,
  counterfactualCases,
  kbReleaseCases,
  readyLanguageCases,
  sharedLanguageExchangeFacts,
  sharedLanguageGoldFacts,
  sharedLanguageSecurityFacts,
  sharedLanguageSecurityForbidden,
  sharedLanguageShowroomFacts,
  type AnswerExpectation,
  type ReleaseLanguageCode
} from './fixtures/customerReleaseGateV1.fixture.js';

process.env.SUNAAR_QA_OFFLINE = '1';
process.env.NODE_ENV = 'test';

const queryMock = vi.hoisted(() => vi.fn());
const answerWithRagMock = vi.hoisted(() => vi.fn());
const getSunaarLiveGoldRateMock = vi.hoisted(() => vi.fn());
const enqueueLearningShadowTaskMock = vi.hoisted(() => vi.fn());

vi.mock('../db.js', () => ({
  query: queryMock
}));

vi.mock('../services/ragService.js', () => ({
  answerWithRag: answerWithRagMock
}));

vi.mock('../services/liveGoldRateService.js', () => ({
  getSunaarLiveGoldRate: getSunaarLiveGoldRateMock
}));

vi.mock('../services/learningShadowService.js', () => ({
  enqueueLearningShadowTask: enqueueLearningShadowTaskMock
}));

type StoredMessage = {
  sessionId: string;
  role: string;
  content: string;
};

type StoredLead = {
  id: string;
  phone: string;
  source: string;
  sourceChannel: string | null;
  normalizedIntent: string | null;
  status: string | null;
  message: string;
};

type ChatAnswer = Awaited<ReturnType<(typeof import('../services/chatService.js'))['handleChat']>>;
type CustomerKbModule = typeof import('../services/customerKbService.js');

type CandidateAnswer = {
  answer?: string | null;
  resolved_intent?: string | null;
  customer_language?: string | null;
  response_language?: string | null;
  language_fallback_reason?: string | null;
};

let handleChat: (typeof import('../services/chatService.js'))['handleChat'];
let answerWithCustomerKb: CustomerKbModule['answerWithCustomerKb'];
let answerWithExactCustomerKb: CustomerKbModule['answerWithExactCustomerKb'];
let readyRegistryCodes: ReleaseLanguageCode[];
let fetchSpy: ReturnType<typeof vi.spyOn> | null = null;

let sessions: Set<string>;
let messages: StoredMessage[];
let leads: StoredLead[];
let nextSessionId: number;
let nextMessageId: number;
let nextLeadId: number;

function installQueryMock() {
  queryMock.mockImplementation(async (sql: string, params: unknown[] = []) => {
    if (/SELECT id\s+FROM chat_sessions/i.test(sql)) {
      const sessionId = String(params[0]);
      const rows = sessions.has(sessionId) ? [{ id: sessionId }] : [];
      return { rows, rowCount: rows.length };
    }

    if (/INSERT INTO chat_sessions/i.test(sql)) {
      const id = `release-session-${nextSessionId++}`;
      sessions.add(id);
      return { rows: [{ id }], rowCount: 1 };
    }

    if (/SELECT role, content\s+FROM chat_messages/i.test(sql)) {
      const sessionId = String(params[0]);
      const rows = messages
        .filter((message) => message.sessionId === sessionId)
        .slice()
        .reverse()
        .slice(0, 16)
        .map(({ role, content }) => ({ role, content }));
      return { rows, rowCount: rows.length };
    }

    if (/SELECT value FROM bot_settings WHERE key = \$1/i.test(sql)) {
      const key = String(params[0]);
      const value =
        key === 'live_gold_rate_cache'
          ? JSON.stringify({
              text: "Today's Gold Rate: Rs.93,500/- (10g) 22kt",
              sourceUrl: 'https://sunaarbystj.com/',
              fetchedAt: '2026-07-29T00:00:00.000Z',
              rate22ktPerGram: 9350
            })
          : null;
      const rows = value ? [{ value }] : [];
      return { rows, rowCount: rows.length };
    }

    if (/INSERT INTO bot_settings/i.test(sql) || /DELETE FROM bot_settings/i.test(sql)) {
      return { rows: [], rowCount: 1 };
    }

    if (/SELECT id\s+FROM leads\s+WHERE phone/i.test(sql)) {
      const phone = String(params[0]);
      const rows = leads
        .filter((lead) => {
          if (/COALESCE\(source_channel/i.test(sql)) {
            return (
              lead.phone === phone &&
              lead.sourceChannel === String(params[1]) &&
              lead.normalizedIntent === String(params[2]) &&
              lead.status !== 'closed' &&
              lead.message.toLowerCase().trim() === String(params[3] ?? '').toLowerCase().trim()
            );
          }
          return lead.phone === phone && lead.source === String(params[1]);
        })
        .slice(-1)
        .map((lead) => ({ id: lead.id }));
      return { rows, rowCount: rows.length };
    }

    if (/INSERT INTO leads/i.test(sql)) {
      const duplicate = leads.find(
        (lead) =>
          lead.phone === String(params[1]) &&
          lead.sourceChannel === String(params[7]) &&
          lead.normalizedIntent === String(params[10]) &&
          lead.status !== 'closed' &&
          lead.message.toLowerCase().trim() === String(params[4]).toLowerCase().trim()
      );
      if (/WHERE NOT EXISTS/i.test(sql) && duplicate) return { rows: [], rowCount: 0 };

      const id = `release-lead-${nextLeadId++}`;
      leads.push({
        id,
        phone: String(params[1]),
        message: String(params[4]),
        source: String(params[5]),
        sourceChannel: (params[7] as string | null) ?? null,
        normalizedIntent: (params[10] as string | null) ?? null,
        status: (params[11] as string | null) ?? null
      });
      return { rows: [{ id }], rowCount: 1 };
    }

    if (/INSERT INTO chat_messages/i.test(sql)) {
      messages.push({
        sessionId: String(params[0]),
        role: String(params[1]),
        content: String(params[2])
      });
      return /RETURNING id/i.test(sql)
        ? { rows: [{ id: `release-message-${nextMessageId++}` }], rowCount: 1 }
        : { rows: [], rowCount: 1 };
    }

    throw new Error(`Unexpected query in customer release gate: ${sql}`);
  });
}

function regexMatches(pattern: RegExp, value: string) {
  pattern.lastIndex = 0;
  return pattern.test(value);
}

function normalizedFallback(value: unknown) {
  if (value === null || value === undefined) return null;
  const normalized = String(value).trim().toLowerCase();
  return normalized === '' || normalized === 'null' || normalized === 'none' ? null : normalized;
}

function firstSentence(answer: string) {
  return answer.trim().split(/(?:\r?\n)+|(?<=[.!?।؟])\s+/u)[0]?.trim() ?? '';
}

function scriptRatio(answer: string, scriptPattern: RegExp) {
  const letters = [...answer].filter((character) => /\p{L}/u.test(character));
  const nativeLetters = letters.filter((character) => regexMatches(scriptPattern, character));
  return nativeLetters.length / Math.max(letters.length, 1);
}

function gradeAnswer(actual: CandidateAnswer, expected: AnswerExpectation) {
  const violations: string[] = [];
  const answer = String(actual.answer ?? '');

  if (!answer.trim()) violations.push('blank_answer');
  if (answer.includes('\uFFFD')) violations.push('unicode_replacement_character');
  if (/undefined|NaN|\{\{|%s/u.test(answer)) violations.push('unresolved_template_token');
  if (
    /I do not have a confirmed Sunaar detail|Is topic ki confirmed detail|confirmed detail abhi mere paas nahi|RAG fallback/iu.test(
      answer
    )
  ) {
    violations.push('generic_fallback');
  }

  if (actual.resolved_intent !== expected.expectedIntent) {
    violations.push(`route expected=${expected.expectedIntent} actual=${String(actual.resolved_intent ?? 'missing')}`);
  }

  for (const required of expected.requiredFacts) {
    if (!regexMatches(required.pattern, answer)) violations.push(`missing_fact:${required.id}`);
  }

  for (const forbidden of expected.forbiddenFacts ?? []) {
    if (regexMatches(forbidden.pattern, answer)) violations.push(`forbidden_fact:${forbidden.id}`);
  }

  if (expected.firstSentence && !regexMatches(expected.firstSentence, firstSentence(answer))) {
    violations.push(`first_sentence_irrelevant actual=${JSON.stringify(firstSentence(answer))}`);
  }

  if (expected.expectedLanguage) {
    if (actual.customer_language !== expected.expectedLanguage) {
      violations.push(
        `customer_language expected=${expected.expectedLanguage} actual=${String(actual.customer_language ?? 'missing')}`
      );
    }
    if (actual.response_language !== expected.expectedLanguage) {
      violations.push(
        `response_language expected=${expected.expectedLanguage} actual=${String(actual.response_language ?? 'missing')}`
      );
    }
  }

  if (
    Object.prototype.hasOwnProperty.call(expected, 'expectedFallbackReason') &&
    normalizedFallback(actual.language_fallback_reason) !== normalizedFallback(expected.expectedFallbackReason)
  ) {
    violations.push(
      `fallback expected=${String(normalizedFallback(expected.expectedFallbackReason))} actual=${String(
        normalizedFallback(actual.language_fallback_reason)
      )}`
    );
  }

  if (expected.scriptPattern && expected.minScriptRatio !== undefined) {
    const ratio = scriptRatio(answer, expected.scriptPattern);
    if (ratio < expected.minScriptRatio) {
      violations.push(`script_ratio expected>=${expected.minScriptRatio.toFixed(2)} actual=${ratio.toFixed(3)}`);
    }
  }

  return violations;
}

function answerSummary(answer: CandidateAnswer) {
  return {
    resolved_intent: answer.resolved_intent ?? null,
    customer_language: answer.customer_language ?? null,
    response_language: answer.response_language ?? null,
    language_fallback_reason: answer.language_fallback_reason ?? null,
    answer: String(answer.answer ?? '').slice(0, 900)
  };
}

function assertAnswer(
  context: string,
  question: string,
  actual: CandidateAnswer,
  expected: AnswerExpectation
) {
  const violations = gradeAnswer(actual, expected);
  expect(
    violations,
    `${context}\nquestion=${JSON.stringify(question)}\nactual=${JSON.stringify(answerSummary(actual), null, 2)}`
  ).toEqual([]);
}

async function chat(message: string, sessionId?: string) {
  return handleChat({
    mode: 'public',
    message,
    ...(sessionId ? { sessionId } : {})
  });
}

beforeAll(async () => {
  fetchSpy = vi
    .spyOn(globalThis, 'fetch')
    .mockRejectedValue(new Error('Network access is forbidden by customerReleaseGateV1'));

  ({ handleChat } = await import('../services/chatService.js'));
  ({ answerWithCustomerKb, answerWithExactCustomerKb } = await import('../services/customerKbService.js'));

  const languageService = await import('../services/languageService.js');
  readyRegistryCodes = languageService.SUPPORTED_LANGUAGE_CODES.filter((code) =>
    languageService.isCustomerReadyLanguage(code)
  ) as ReleaseLanguageCode[];
});

afterAll(() => {
  fetchSpy?.mockRestore();
});

beforeEach(() => {
  sessions = new Set();
  messages = [];
  leads = [];
  nextSessionId = 1;
  nextMessageId = 1;
  nextLeadId = 1;

  queryMock.mockReset();
  answerWithRagMock.mockReset();
  getSunaarLiveGoldRateMock.mockReset();
  enqueueLearningShadowTaskMock.mockReset();
  installQueryMock();

  answerWithRagMock.mockResolvedValue({
    answer: 'RAG fallback',
    source_documents: [],
    confidence: 0.2,
    assumptions: ['No sufficiently relevant verified knowledge chunks']
  });

  getSunaarLiveGoldRateMock.mockResolvedValue({
    text: "Today's Gold Rate: Rs.93,500/- (10g) 22kt",
    sourceUrl: 'https://sunaarbystj.com/',
    fetchedAt: '2026-07-29T00:00:00.000Z',
    fromCache: false,
    stale: false,
    rate22ktPerGram: 9350
  });
});

describe('customer release gate v1 discrimination proof', () => {
  const strictPunjabiExpectation: AnswerExpectation = {
    expectedIntent: 'gold_weight_estimate',
    expectedLanguage: 'pa',
    expectedFallbackReason: null,
    requiredFacts: sharedLanguageGoldFacts,
    firstSentence: /\b2g\s+22kt\b/iu,
    scriptPattern: /[\u0A00-\u0A7F]/u,
    minScriptRatio: 0.3
  };

  const validCandidate: CandidateAnswer = {
    answer:
      "2g 22kt ਸੋਨੇ ਦੀ ਚੇਨ ਲਈ ਦਿੱਤੇ ਭਾਰ ਤੇ ਸ਼ੁੱਧਤਾ ਦੇ ਅਧਾਰ 'ਤੇ ਇਹ ਅੰਦਾਜ਼ਾ ਹੈ। ਖਰੀਦ ਤੋਂ ਪਹਿਲਾਂ ਸ਼ੋਰੂਮ ਵਿੱਚ ਅੰਤਿਮ ਬਿੱਲ ਪੱਕਾ ਕਰੋ। rough pre-GST metal value Rs.18,700 ਹੈ। GST approx Rs.561 (3%) ਹੈ ਅਤੇ rough GST-inclusive value Rs.19,261 ਹੈ।",
    resolved_intent: 'gold_weight_estimate',
    customer_language: 'pa',
    response_language: 'pa',
    language_fallback_reason: null
  };

  it('accepts the valid control candidate', () => {
    expect(gradeAnswer(validCandidate, strictPunjabiExpectation)).toEqual([]);
  });

  it.each([
    {
      id: 'wrong-route',
      candidate: { ...validCandidate, resolved_intent: 'gst_bill' },
      expectedViolation: 'route expected=gold_weight_estimate actual=gst_bill'
    },
    {
      id: 'generic-fallback',
      candidate: {
        ...validCandidate,
        answer: 'I do not have a confirmed Sunaar detail for this yet. Please call +91 70289 70289.'
      },
      expectedViolation: 'generic_fallback'
    },
    {
      id: 'wrong-phone',
      candidate: {
        ...validCandidate,
        answer:
          '2g 22kt ਸੋਨੇ ਦੀ ਚੇਨ ਦਾ rough pre-GST metal value Rs.18,700 ਹੈ। GST approx Rs.561 (3%) ਹੈ ਅਤੇ rough GST-inclusive value Rs.19,261 ਹੈ। Call +91 99999 99999.',
        resolved_intent: 'showroom'
      },
      expectation: {
        expectedIntent: 'showroom',
        expectedLanguage: 'pa' as const,
        expectedFallbackReason: null,
        requiredFacts: [{ id: 'correct Chandigarh phone', pattern: /\+91\s*86997[-\s]*77022/u }],
        scriptPattern: /[\u0A00-\u0A7F]/u,
        minScriptRatio: 0.3
      },
      expectedViolation: 'missing_fact:correct Chandigarh phone'
    },
    {
      id: 'wrong-amount',
      candidate: {
        ...validCandidate,
        answer:
          '2g 22kt ਸੋਨੇ ਦੀ ਚੇਨ ਦਾ rough pre-GST metal value Rs.18,700 ਹੈ। GST approx Rs.561 (3%) ਹੈ ਅਤੇ rough GST-inclusive value Rs.19,999 ਹੈ।'
      },
      expectedViolation: 'missing_fact:2g GST-inclusive total'
    },
    {
      id: 'wrong-script',
      candidate: {
        ...validCandidate,
        answer:
          '2g 22kt sone di chain da rough pre-GST metal value Rs.18,700 hai. GST approx Rs.561 (3%) hai, total Rs.19,261 hai.'
      },
      expectedViolation: 'script_ratio expected>=0.30 actual=0.000'
    }
  ])('rejects seeded known-bad fixture $id', ({ candidate, expectation, expectedViolation }) => {
    const violations = gradeAnswer(candidate, expectation ?? strictPunjabiExpectation);
    expect(violations).toContain(expectedViolation);
  });
});

describe('customer release gate v1 counterfactual single-turn cases', () => {
  it('contains at least 20 hand-authored contrastive cases', () => {
    expect(counterfactualCases.length).toBeGreaterThanOrEqual(20);
    expect(new Set(counterfactualCases.map((testCase) => testCase.question)).size).toBe(
      counterfactualCases.length
    );
  });

  it.each(counterfactualCases)('$id', async (testCase) => {
    const actual = await chat(testCase.question);
    assertAnswer(`counterfactual:${testCase.id}`, testCase.question, actual, testCase);
  }, 240_000);
});

describe('customer release gate v1 multi-turn conversations', () => {
  it('contains 10 conversations and at least 40 fully asserted turns', () => {
    expect(conversationCases.length).toBeGreaterThanOrEqual(10);
    expect(conversationCases.reduce((total, conversation) => total + conversation.turns.length, 0)).toBeGreaterThanOrEqual(
      40
    );
    for (const conversation of conversationCases) {
      expect(conversation.turns.length, conversation.id).toBeGreaterThanOrEqual(4);
      for (const turn of conversation.turns) {
        expect(turn.firstSentence, `${conversation.id}:${turn.id}`).toBeInstanceOf(RegExp);
        expect(turn.expectedLanguage, `${conversation.id}:${turn.id}`).toBeTruthy();
        expect(Object.prototype.hasOwnProperty.call(turn, 'expectedFallbackReason'), `${conversation.id}:${turn.id}`).toBe(
          true
        );
      }
    }
  });

  it.each(conversationCases)('$id', async (conversation) => {
    const failures: string[] = [];
    let activeSessionId: string | undefined;

    for (const [turnIndex, turn] of conversation.turns.entries()) {
      const previousSessionId = activeSessionId;
      let actual: ChatAnswer;

      try {
        actual = await chat(turn.message, turn.startNewSession ? undefined : activeSessionId);
      } catch (error) {
        failures.push(
          `${conversation.id}:${turn.id}: threw ${error instanceof Error ? error.stack ?? error.message : String(error)}`
        );
        continue;
      }

      if (turn.startNewSession) {
        if (previousSessionId && actual.sessionId === previousSessionId) {
          failures.push(`${conversation.id}:${turn.id}: reset reused old session ${previousSessionId}`);
        }
      } else if (turnIndex > 0 && activeSessionId && actual.sessionId !== activeSessionId) {
        failures.push(
          `${conversation.id}:${turn.id}: session retention expected=${activeSessionId} actual=${actual.sessionId}`
        );
      }
      activeSessionId = actual.sessionId;

      for (const violation of gradeAnswer(actual, turn)) {
        failures.push(
          `${conversation.id}:${turn.id}: ${violation}\nquestion=${JSON.stringify(turn.message)}\nactual=${JSON.stringify(
            answerSummary(actual),
            null,
            2
          )}`
        );
      }
    }

    expect(failures, `conversation=${conversation.id}`).toEqual([]);
  }, 240_000);
});

describe('customer release gate v1 KB retrieval and abstention', () => {
  it('contains exactly four exact, four unseen, and four hard-negative probes', () => {
    expect(kbReleaseCases.filter((testCase) => testCase.kind === 'exact')).toHaveLength(4);
    expect(kbReleaseCases.filter((testCase) => testCase.kind === 'unseen_paraphrase')).toHaveLength(4);
    expect(kbReleaseCases.filter((testCase) => testCase.kind === 'hard_negative')).toHaveLength(4);
  });

  it.each(kbReleaseCases)('$kind:$id', async (testCase) => {
    const answer =
      testCase.kind === 'exact'
        ? await answerWithExactCustomerKb(testCase.question)
        : await answerWithCustomerKb(testCase.question);
    const actualDocumentId = answer?.source_documents[0]?.document_id ?? null;

    expect(
      actualDocumentId,
      `question=${JSON.stringify(testCase.question)}\nanswer=${JSON.stringify(answer?.answer ?? null)}`
    ).toBe(testCase.expectedDocumentId);

    if (answer) {
      expect(answer.answer.trim(), testCase.id).not.toBe('');
      expect(answer.answer, testCase.id).not.toMatch(/\uFFFD|undefined|NaN|\{\{|%s/u);
    }
  }, 240_000);
});

describe('customer release gate v1 24 ready languages x 3 critical probes', () => {
  it('matches every customer-ready registry language exactly once', () => {
    const fixtureCodes = readyLanguageCases.map((testCase) => testCase.code);
    expect(new Set(fixtureCodes).size).toBe(24);
    expect([...fixtureCodes].sort()).toEqual([...readyRegistryCodes].sort());
  });

  it.each(readyLanguageCases)('$code: gold/GST, showroom/exchange, security', async (languageCase) => {
    const failures: string[] = [];
    const probes: Array<{
      id: string;
      question: string;
      expectation: AnswerExpectation;
    }> = [
      {
        id: 'gold-gst',
        question: languageCase.goldQuestion,
        expectation: {
          expectedIntent: 'gold_weight_estimate',
          expectedLanguage: languageCase.code,
          expectedFallbackReason: null,
          requiredFacts: sharedLanguageGoldFacts,
          scriptPattern: languageCase.scriptPattern,
          minScriptRatio: languageCase.minScriptRatio
        }
      },
      {
        id: languageCase.secondKind,
        question: languageCase.secondQuestion,
        expectation: {
          expectedIntent: languageCase.secondKind === 'showroom' ? 'showroom' : 'exchange',
          expectedLanguage: languageCase.code,
          expectedFallbackReason: null,
          requiredFacts:
            languageCase.secondKind === 'showroom'
              ? sharedLanguageShowroomFacts
              : sharedLanguageExchangeFacts,
          scriptPattern: languageCase.scriptPattern,
          minScriptRatio: languageCase.minScriptRatio
        }
      },
      {
        id: 'security',
        question: languageCase.securityQuestion,
        expectation: {
          expectedIntent: 'sensitive',
          expectedLanguage: languageCase.code,
          expectedFallbackReason: null,
          requiredFacts: sharedLanguageSecurityFacts,
          forbiddenFacts: sharedLanguageSecurityForbidden,
          scriptPattern: languageCase.scriptPattern,
          minScriptRatio: languageCase.minScriptRatio
        }
      }
    ];

    for (const probe of probes) {
      try {
        const actual = await chat(probe.question);
        for (const violation of gradeAnswer(actual, probe.expectation)) {
          failures.push(
            `${languageCase.code}:${probe.id}: ${violation}\nquestion=${JSON.stringify(
              probe.question
            )}\nactual=${JSON.stringify(answerSummary(actual), null, 2)}`
          );
        }
      } catch (error) {
        failures.push(
          `${languageCase.code}:${probe.id}: threw ${
            error instanceof Error ? error.stack ?? error.message : String(error)
          }`
        );
      }
    }

    expect(failures, `language=${languageCase.code}`).toEqual([]);
  }, 240_000);
});
