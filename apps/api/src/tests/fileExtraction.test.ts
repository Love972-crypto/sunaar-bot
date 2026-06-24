import { describe, expect, it } from 'vitest';
import { allowedExtensions } from '../services/fileExtractionService.js';

describe('file upload validation', () => {
  it('blocks unsafe extensions', () => {
    expect(allowedExtensions.has('.exe')).toBe(false);
  });

  it('allows document formats', () => {
    expect(allowedExtensions.has('.pdf')).toBe(true);
    expect(allowedExtensions.has('.xlsx')).toBe(true);
  });
});
