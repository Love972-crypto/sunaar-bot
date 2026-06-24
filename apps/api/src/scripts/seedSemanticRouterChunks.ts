import { query, withTransaction } from '../db.js';
import { hashContent } from '../services/chunkService.js';

const sourceFileName = 'sunaar-public-semantic-router-seed.txt';
const version = '2026-06-21-semantic-router';

const chunks = [
  {
    title: 'Hallmark and HUID semantic public routing',
    category: 'Customer FAQs',
    content:
      'Hallmark and HUID semantic routing for public Sunaar questions. Customer may ask: asli sone ki guarantee kaise milegi, real gold proof, genuine gold assurance, purity verification, BIS certified jewellery, HUID number, hallmark tag, original sona ka proof. Verified answer topic: HUID means Hallmark Unique Identification; hallmarked/HUID jewellery keeps purity traceable and verified. Exact product purity and HUID can be checked on bill/tag at showroom.'
  },
  {
    title: 'Repair resize service semantic public routing',
    category: 'Website expanded public FAQ',
    content:
      'Repair and resize semantic routing for public Sunaar questions. Customer may ask: anguthi tight ho gayi, ring loose hai, size badal sakta hai kya, fitting issue, resizing, repair service, polishing, cleaning, stone replacement, jewellery service and care. Verified answer topic: Sunaar Services and Care lists jewellery cleaning, jewellery repair, ring sizing, and stone replacement support. Customer should share item photo/details or visit/call/WhatsApp Sunaar.'
  },
  {
    title: 'Wedding bridal collection semantic public routing',
    category: 'Website expanded public FAQ',
    content:
      'Wedding and collection semantic routing for public Sunaar questions. Customer may ask: shaadi wale gehne, bridal jewellery, dulhan set, wedding collection, necklace set, bangles, men kada, gents jewellery, daily wear jewellery, catalogue. Verified answer topic: Sunaar website lists collections including Bridal Edit, Kundan Glory, Diamond Love, Mangalam, Luxe Gents, Turkish Treasure, Mohini, and Daily Bling. Exact stock and price must be confirmed by showroom/WhatsApp.'
  },
  {
    title: 'Contact support semantic public routing',
    category: 'Store/showroom information',
    content:
      'Contact and support semantic routing for public Sunaar questions. Customer may ask: madad ke liye kis number par baat karu, help chahiye, support number, phone par baat, WhatsApp, call back, customer support, helpline, showroom contact. Verified answer topic: Sunaar public call and WhatsApp number is +91 7028970289. Use it for current rate, stock, product pricing, visit booking, scheme details, repair queries, and policy confirmation.'
  },
  {
    title: 'Old gold exchange semantic public routing',
    category: 'Customer FAQs',
    content:
      'Old gold exchange semantic routing for public Sunaar questions. Customer may ask: purane gehne dekar naye le sakte hain, old jewellery exchange, purana sona exchange, buyback, old gold value, exchange karna hai. Verified answer topic: exchange or buyback value depends on purity, weight, condition, current rate, and company policy. Customer should bring old jewellery to showroom or contact Sunaar on WhatsApp/call.'
  },
  {
    title: 'GST invoice semantic public routing',
    category: 'Website expanded public FAQ',
    content:
      'GST invoice semantic routing for public Sunaar questions. Customer may ask: tax wala pakka document milega kya, GST bill milega, invoice, pakka bill, purchase bill, tax invoice. Verified owner-confirmed answer topic: Sunaar provides GST bill/invoice for purchases. Final invoice depends on billed weight, purity, GST, product details, and showroom quote.'
  },
  {
    title: 'Silver rate semantic public routing',
    category: 'Customer FAQs',
    content:
      'Silver rate semantic routing for public Sunaar questions. Customer may ask: chandi ka aaj ka bhav, chaandi rate, silver price today, current silver rate, live silver daam. Verified public answer topic: verified/live silver rate is not currently available to the bot. For current silver confirmation, customer should call or WhatsApp Sunaar at +91 7028970289. Do not mention gold rate as the main silver answer.'
  },
  {
    title: 'Making charges semantic public routing',
    category: 'Making charges and pricing transparency',
    content:
      'Making charges semantic routing for public Sunaar questions. Customer may ask: banwai fees, jewellery labour charge, alag se making cost, making per gram, making percentage, scheme join karni padegi kya, zero making. Owner-confirmed rule: Sunaar has 0% making charges on all gold jewellery for every customer. No scheme, membership, or Bhandhan enrollment is required. Final bill depends on gold weight, current gold rate, purity, GST, stones, product details, and selected design.'
  }
];

await withTransaction(async (client) => {
  const existing = await client.query<{ id: string }>('SELECT id FROM documents WHERE source_file_name = $1', [sourceFileName]);
  let documentId = existing.rows[0]?.id;

  if (!documentId) {
    const result = await client.query<{ id: string }>(
      `INSERT INTO documents(source_file_name, storage_path, source_type, uploaded_by, document_category, business_area, access_level, version, embedding_status)
       VALUES ($1, $2, $3, NULL, $4, $5, $6, $7, 'completed')
       RETURNING id`,
      [sourceFileName, sourceFileName, 'txt', 'Semantic router public QA', 'Public customer support', 'public', version]
    );
    documentId = result.rows[0].id;
  } else {
    await client.query(
      `UPDATE documents
       SET document_category = $1, business_area = $2, access_level = 'public', version = $3, is_active = 1, embedding_status = 'completed', updated_at = now()
       WHERE id = $4`,
      ['Semantic router public QA', 'Public customer support', version, documentId]
    );
    await client.query('UPDATE document_chunks SET is_active = 0 WHERE document_id = $1', [documentId]);
  }

  await client.query('DELETE FROM document_chunks_fts WHERE chunk_id IN (SELECT id FROM document_chunks WHERE document_id = $1)', [
    documentId
  ]);

  for (const [index, chunk] of chunks.entries()) {
    const content = `${chunk.title}\n\nSource: Sunaar verified public assistant semantic routing\n${chunk.content}`;
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO document_chunks(
        document_id, chunk_index, content, content_hash, source_file_name, source_type,
        uploaded_by, document_category, business_area, access_level, page_number, row_number, version, is_active
      )
      VALUES ($1,$2,$3,$4,$5,'txt',NULL,$6,'Public customer support','public',NULL,NULL,$7,1)
      RETURNING id`,
      [documentId, index, content, hashContent(content), sourceFileName, chunk.category, version]
    );
    await client.query(
      `INSERT INTO document_chunks_fts(chunk_id, content, source_file_name, document_category, business_area, access_level)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [inserted.rows[0].id, content, sourceFileName, chunk.category, 'Public customer support', 'public']
    );
  }

  await client.query('UPDATE documents SET chunk_count = $1, updated_at = now() WHERE id = $2', [chunks.length, documentId]);
});

console.log(`Seeded ${chunks.length} semantic public routing chunks from ${sourceFileName}.`);
