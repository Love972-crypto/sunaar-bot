import { describe, expect, it, vi } from 'vitest';

const rows = vi.hoisted(() => {
  const row = (id: string, content: string) => ({
    id,
    document_id: 'doc',
    content,
    source_file_name: `${id}.txt`,
    document_category: 'Customer FAQs',
    business_area: 'Public customer support',
    access_level: 'public',
    page_number: null,
    row_number: null,
    score: 1
  });
  return [
    row('hallmark', 'Hallmark HUID BIS jewellery FAQ. HUID means Hallmark Unique Identification. Hallmarked jewellery keeps purity traceable and verified.'),
    row('repair', 'Repair resizing and polishing FAQ. Sunaar Services and Care includes jewellery repair, ring sizing, polishing, cleaning, and stone replacement support.'),
    row('collection', 'Public collections. Sunaar lists Bridal Edit, Kundan Glory, Luxe Gents, Mangalam, Daily Bling, necklace, bangles, and wedding jewellery collections.'),
    row('contact', 'Contact and support. Sunaar public call and WhatsApp number: +91 7028970289 for help, support, visit booking, and product pricing.'),
    row('exchange', 'Exchange and buyback policy routing. Old gold exchange and buyback value depend on purity, weight, condition, current rate, and company policy.'),
    row('diamond', 'Diamond jewellery and certification FAQ. Diamond product details, certificate, quality, cut, clarity, colour, carat, and setting are confirmed item-wise.'),
    row('stock', 'Stock and availability policy. Live stock showroom-wise can change and static stock is not confirmed by the bot.'),
    row('making', 'Sunaar has 0% making charges on all gold jewellery for every customer. No scheme or membership is required.')
  ];
});

vi.mock('../db.js', () => ({
  query: vi.fn(async () => ({ rows }))
}));

vi.mock('../security/accessControl.js', () => ({
  allowedAccessLevelsForUser: () => ['public']
}));

vi.mock('../services/embeddingService.js', () => ({
  embedText: vi.fn(async () => [1, 0, 0])
}));

vi.mock('../services/vectorStore.js', () => ({
  searchVectors: vi.fn(async () => [
    { chunkId: 'diamond', score: 0.99 },
    { chunkId: 'stock', score: 0.98 },
    { chunkId: 'making', score: 0.97 }
  ])
}));

describe('retrieval topic router and reranker', () => {
  it.each([
    ['asli sone ki guarantee kaise milegi', 'hallmark'],
    ['anguthi tight ho gayi size badal sakta hai kya', 'repair'],
    ['shaadi wale gehne available hain kya', 'collection'],
    ['roz pehnne wali jewellery available hai', 'collection'],
    ['madad ke liye kis number par baat karu', 'contact'],
    ['purane gehne dekar naye le sakte hain', 'exchange']
  ])('keeps paraphrase query on the correct business topic: %s', async (queryText, expectedId) => {
    const { retrieveChunks } = await import('../services/retrievalService.js');

    const chunks = await retrieveChunks({ queryText, mode: 'public' });

    expect(chunks[0]?.id).toBe(expectedId);
    expect(chunks[0]?.id).not.toBe('diamond');
    expect(chunks[0]?.id).not.toBe('stock');
  });

  it.each([
    ['daily wear jewellery collection'],
    ['daily wear jewellery hai kya'],
    ['daliy ware jewellery hai kya']
  ])('keeps daily-wear query on the collection topic: %s', async (queryText) => {
    const { retrieveChunks } = await import('../services/retrievalService.js');

    const chunks = await retrieveChunks({ queryText, mode: 'public' });

    expect(chunks[0]?.id).toBe('collection');
    expect(chunks[0]?.content).toContain('Daily Bling');
    expect(chunks[0]?.id).not.toBe('diamond');
    expect(chunks[0]?.id).not.toBe('stock');
  });
});
