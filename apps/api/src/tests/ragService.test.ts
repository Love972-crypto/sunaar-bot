import { describe, expect, it, vi } from 'vitest';
import type { RetrievedChunk } from '../types.js';

vi.mock('../db.js', () => ({
  query: vi.fn()
}));

vi.mock('../services/llmService.js', () => ({
  generateChatCompletion: vi.fn()
}));

vi.mock('../services/retrievalService.js', () => ({
  retrieveChunks: vi.fn()
}));

function chunk(content: string, score: number): RetrievedChunk {
  return {
    id: 'chunk-1',
    documentId: 'doc-1',
    content,
    score,
    sourceFileName: 'test.txt',
    documentCategory: 'Customer FAQs',
    businessArea: 'Public customer support',
    accessLevel: 'public',
    pageNumber: null,
    rowNumber: null
  };
}

describe('RAG confidence calibration', () => {
  it('does not report perfect confidence for weak retrieved chunks', async () => {
    const { calculateConfidence } = await import('../services/ragService.js');
    const confidence = calculateConfidence(
      'return policy kya hai',
      [chunk('Exact travel distance needs Maps or geocoding integration.', 1)]
    );

    expect(confidence).toBeLessThan(1);
    expect(confidence).toBeLessThanOrEqual(0.18);
  });

  it('keeps strong business matches high but below perfect', async () => {
    const { calculateConfidence } = await import('../services/ragService.js');
    const confidence = calculateConfidence(
      'making charges per gram ya percentage',
      [chunk('Sunaar pe all gold jewellery par 0% making charges hai. No per gram making charge applies.', 1)]
    );

    expect(confidence).toBeGreaterThan(0.9);
    expect(confidence).toBeLessThan(1);
  });
});
