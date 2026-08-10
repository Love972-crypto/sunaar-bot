import { describe, expect, it } from 'vitest';
import { publicResponse } from '../services/chatService.js';

describe('public chat response boundary', () => {
  it('keeps customer fields and strips internal diagnostics', () => {
    const response = publicResponse({
      sessionId: 'session-1',
      messageId: 'message-1',
      answer: 'Verified customer-safe answer',
      assumptions: [],
      source_documents: [
        {
          document_id: 'document-1',
          chunk_id: 'chunk-1',
          source_file_name: 'internal-file-name.pdf',
          document_category: 'policy'
        }
      ],
      confidence: 0.95,
      customer_language: 'Hindi',
      response_language: 'hi',
      language_confidence: 0.99,
      language_fallback_reason: null,
      background_activity: {
        mode: 'public',
        route: 'private_route_name',
        answer_source: 'private source',
        confidence: 0.95,
        started_at: '2026-07-15T00:00:00.000Z',
        finished_at: '2026-07-15T00:00:00.010Z',
        elapsed_ms: 10,
        steps: []
      }
    });

    expect(response).toMatchObject({
      sessionId: 'session-1',
      messageId: 'message-1',
      answer: 'Verified customer-safe answer',
      response_language: 'hi'
    });
    expect(response).not.toHaveProperty('source_documents');
    expect(response).not.toHaveProperty('confidence');
    expect(response).not.toHaveProperty('background_activity');
    expect(response).not.toHaveProperty('language_confidence');
    expect(response).not.toHaveProperty('language_fallback_reason');
  });
});
