import { beforeEach, describe, expect, it, vi } from 'vitest';

const queryMock = vi.hoisted(() => vi.fn());
const searchVectorsMock = vi.hoisted(() => vi.fn());

vi.mock('../config.js', () => ({ config: { VECTOR_TOP_K: 5 } }));
vi.mock('../db.js', () => ({ query: queryMock }));
vi.mock('../security/accessControl.js', () => ({ allowedAccessLevelsForUser: () => ['public'] }));
vi.mock('../services/embeddingService.js', () => ({ embedText: vi.fn(async () => [1, 0, 0]) }));
vi.mock('../services/vectorStore.js', () => ({ searchVectors: searchVectorsMock }));

describe('retrieval access reauthorization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    searchVectorsMock.mockResolvedValue([{ chunkId: 'revoked-chunk', score: 0.99 }]);
    queryMock.mockResolvedValue({ rows: [], rowCount: 0 });
  });

  it('drops a stale vector result when its parent document is no longer public', async () => {
    const { retrieveChunks } = await import('../services/retrievalService.js');

    const chunks = await retrieveChunks({ queryText: 'private policy', mode: 'public', semanticOnly: true });

    expect(chunks).toEqual([]);
    expect(queryMock).toHaveBeenCalledTimes(1);
    const [sql, params] = queryMock.mock.calls[0];
    expect(sql).toContain('JOIN documents d ON d.id = dc.document_id');
    expect(sql).toContain('d.is_active = 1');
    expect(sql).toContain('d.access_level IN');
    expect(params).toEqual(['revoked-chunk', 'public']);
  });

  it('returns parent document access metadata instead of stale duplicated chunk metadata', async () => {
    queryMock.mockResolvedValue({
      rows: [
        {
          id: 'revoked-chunk',
          document_id: 'document-1',
          content: 'Public policy answer',
          source_file_name: 'policy.txt',
          document_category: 'public-policy',
          business_area: 'customer-support',
          access_level: 'public',
          page_number: null,
          row_number: null
        }
      ],
      rowCount: 1
    });
    const { retrieveChunks } = await import('../services/retrievalService.js');

    const chunks = await retrieveChunks({ queryText: 'policy', mode: 'public', semanticOnly: true });

    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toMatchObject({
      id: 'revoked-chunk',
      accessLevel: 'public',
      documentCategory: 'public-policy',
      businessArea: 'customer-support'
    });
  });
});
