import { describe, expect, it, vi } from 'vitest';

vi.mock('../db.js', () => ({
  query: vi.fn(async () => ({
    rows: [
      showroomRow('1', 'Sunaar Chandigarh showroom. Address: Sector 22D. Phone number: +91 1.'),
      showroomRow('2', 'Sunaar NAC Manimajra showroom. Address: SCO 821. Phone number: +91 2.'),
      showroomRow('3', 'Sunaar New Delhi Lajpat Nagar showroom. Address: Lajpat Nagar. Phone number: +91 3.'),
      showroomRow('4', 'Sunaar New Delhi Rajouri Garden showroom. Address: Rajouri Garden. Phone number: +91 4.'),
      showroomRow('5', 'Sunaar New Delhi Pitampura showroom. Address: Pitampura. Phone number: +91 5.')
    ]
  }))
}));

vi.mock('../security/accessControl.js', () => ({
  allowedAccessLevelsForUser: () => ['public']
}));

vi.mock('../services/embeddingService.js', () => ({
  embedText: vi.fn(async () => [1])
}));

vi.mock('../services/vectorStore.js', () => ({
  searchVectors: vi.fn(async () => [])
}));

function showroomRow(id: string, content: string) {
  return {
    id,
    document_id: 'doc',
    content,
    source_file_name: 'sunaar-public-website-showrooms.txt',
    document_category: 'Store/showroom information',
    business_area: 'Public customer support',
    access_level: 'public',
    page_number: null,
    row_number: null,
    score: 1
  };
}

describe('retrieval service showroom location filtering', () => {
  it('returns only Delhi showroom chunks for Delhi showroom queries', async () => {
    const { retrieveChunks } = await import('../services/retrievalService.js');

    const chunks = await retrieveChunks({ queryText: 'muj tum ye btao ki delhi me kaha hai showroom', mode: 'public' });

    expect(chunks.map((chunk) => chunk.id)).toEqual(['3', '4', '5']);
    expect(chunks.some((chunk) => chunk.content.includes('Chandigarh'))).toBe(false);
    expect(chunks.some((chunk) => chunk.content.includes('Manimajra'))).toBe(false);
  });

  it('treats city location questions as showroom location queries', async () => {
    const { retrieveChunks } = await import('../services/retrievalService.js');

    const chunks = await retrieveChunks({ queryText: 'delhi ki location batao', mode: 'public' });

    expect(chunks.map((chunk) => chunk.id)).toEqual(['3', '4', '5']);
  });

  it('treats city plus showroom plus batao as a showroom list query', async () => {
    const { retrieveChunks } = await import('../services/retrievalService.js');

    const chunks = await retrieveChunks({ queryText: 'delhi ke showrooms batao', mode: 'public' });

    expect(chunks.map((chunk) => chunk.id)).toEqual(['3', '4', '5']);
  });

  it('applies the same city filter to Chandigarh showroom queries', async () => {
    const { retrieveChunks } = await import('../services/retrievalService.js');

    const chunks = await retrieveChunks({ queryText: 'muj tum ye btao chandigarh showroom kaha hai', mode: 'public' });

    expect(chunks.map((chunk) => chunk.id)).toEqual(['1']);
    expect(chunks[0].content).toContain('Chandigarh');
  });

  it('applies the same city filter to Manimajra/NAC showroom queries', async () => {
    const { retrieveChunks } = await import('../services/retrievalService.js');

    const chunks = await retrieveChunks({ queryText: 'NAC manimajra location batao', mode: 'public' });

    expect(chunks.map((chunk) => chunk.id)).toEqual(['2']);
    expect(chunks[0].content).toContain('Manimajra');
  });

  it('maps Panchkula showroom queries to the NAC Manimajra showroom chunk', async () => {
    const { retrieveChunks } = await import('../services/retrievalService.js');

    const chunks = await retrieveChunks({ queryText: 'Panchkula showroom details', mode: 'public' });

    expect(chunks.map((chunk) => chunk.id)).toEqual(['2']);
    expect(chunks[0].content).toContain('Manimajra');
  });

  it('does not dump all showrooms when a known location has no verified showroom chunk', async () => {
    const { retrieveChunks } = await import('../services/retrievalService.js');

    const chunks = await retrieveChunks({ queryText: 'mohali showroom kaha hai', mode: 'public' });

    expect(chunks).toEqual([]);
  });
});
