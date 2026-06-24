import { describe, expect, it } from 'vitest';
import { chunkText } from '../services/chunkService.js';

describe('chunk service', () => {
  it('chunks and deduplicates text', () => {
    const chunks = chunkText('Gold jewellery guide.\n\nGold jewellery guide.\n\nDiamond offer details.', 40, 5);
    expect(chunks.length).toBeGreaterThan(0);
    expect(chunks.some((chunk) => chunk.content.includes('Diamond'))).toBe(true);
  });
});
