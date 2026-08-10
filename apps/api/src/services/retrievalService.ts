import { config } from '../config.js';
import { query } from '../db.js';
import { allowedAccessLevelsForUser } from '../security/accessControl.js';
import type { AuthUser, RetrievedChunk } from '../types.js';
import { embedText } from './embeddingService.js';
import { searchVectors } from './vectorStore.js';

export async function retrieveChunks(input: {
  queryText: string;
  mode: 'public' | 'internal';
  user?: AuthUser;
  filters?: {
    documentCategory?: string;
    businessArea?: string;
  };
  semanticOnly?: boolean;
}) {
  const accessLevels = allowedAccessLevelsForUser(input.user, input.mode);
  if (!input.semanticOnly && isShowroomListQuery(input.queryText)) {
    return showroomLocationChunks(accessLevels, input.queryText);
  }

  const keywordRows = input.semanticOnly ? [] : await keywordSearch(input.queryText, accessLevels, input.filters);
  const topicRows = input.semanticOnly ? [] : await topicSearch(input.queryText, accessLevels, input.filters);
  let vectorRows: Array<{ chunkId: string; score: number }> = [];
  try {
    const embedding = await embedText(input.queryText);
    vectorRows = await searchVectors({
      embedding,
      accessLevels,
      topK: config.VECTOR_TOP_K,
      filters: input.filters
    });
  } catch (error) {
    if (process.env.NODE_ENV !== 'test') {
      console.warn(`Vector retrieval skipped: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const chunks = await chunksByIds(
    [...new Set([...topicRows.map((row) => row.chunkId), ...keywordRows.map((row) => row.chunkId), ...vectorRows.map((row) => row.chunkId)])],
    accessLevels
  );
  const scoreById = new Map<string, number>();
  for (const row of vectorRows) scoreById.set(row.chunkId, Math.max(scoreById.get(row.chunkId) ?? 0, row.score));
  for (const row of keywordRows) scoreById.set(row.chunkId, Math.max(scoreById.get(row.chunkId) ?? 0, row.score));
  for (const row of topicRows) scoreById.set(row.chunkId, Math.max(scoreById.get(row.chunkId) ?? 0, row.score));

  return rerankChunks(input.queryText, chunks, scoreById, { semanticOnly: input.semanticOnly }).slice(0, config.VECTOR_TOP_K);
}

async function showroomLocationChunks(accessLevels: string[], queryText: string) {
  const placeholders = accessLevels.map((_, index) => `$${index + 1}`).join(',');
  const locationTerms = showroomLocationTerms(queryText);
  const result = await query(
    `
      SELECT
        dc.id,
        dc.document_id,
        dc.content,
        dc.source_file_name,
        d.document_category,
        d.business_area,
        d.access_level,
        dc.page_number,
        dc.row_number,
        1 AS score
      FROM document_chunks dc
      JOIN documents d ON d.id = dc.document_id
      WHERE dc.is_active = 1
        AND d.is_active = 1
        AND d.access_level IN (${placeholders})
        AND lower(dc.content) LIKE '%showroom%'
        AND lower(dc.content) LIKE '%address:%'
      ORDER BY dc.chunk_index ASC
      LIMIT ${config.VECTOR_TOP_K}
    `,
    accessLevels
  );
  const chunks = mapRows(result.rows);
  if (!locationTerms.length) return chunks;
  const matching = chunks.filter((chunk) => {
    const content = chunk.content.toLowerCase();
    return locationTerms.some((term) => content.includes(term));
  });
  return matching;
}

async function keywordSearch(
  queryText: string,
  accessLevels: string[],
  filters?: {
    documentCategory?: string;
    businessArea?: string;
  }
) {
  const terms = importantTerms(queryText);
  if (!terms.length) return [];
  const placeholders = accessLevels.map((_, index) => `$${index + 1}`).join(',');
  const result = await query(
    `
      SELECT
        dc.id,
        dc.content
      FROM document_chunks dc
      JOIN documents d ON d.id = dc.document_id
      WHERE dc.is_active = 1
        AND d.is_active = 1
        AND d.access_level IN (${placeholders})
        ${filters?.documentCategory ? `AND d.document_category = $${accessLevels.length + 1}` : ''}
        ${filters?.businessArea ? `AND d.business_area = $${accessLevels.length + (filters?.documentCategory ? 2 : 1)}` : ''}
    `,
    [
      ...accessLevels,
      ...(filters?.documentCategory ? [filters.documentCategory] : []),
      ...(filters?.businessArea ? [filters.businessArea] : [])
    ]
  );

  return result.rows
    .map((row) => ({
      chunkId: row.id as string,
      score: lexicalScore(queryText, row.content as string, terms)
    }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, config.VECTOR_TOP_K);
}

async function topicSearch(
  queryText: string,
  accessLevels: string[],
  filters?: {
    documentCategory?: string;
    businessArea?: string;
  }
) {
  const topic = detectQueryTopic(queryText);
  if (!topic) return [];
  const placeholders = accessLevels.map((_, index) => `$${index + 1}`).join(',');
  const result = await query(
    `
      SELECT
        dc.id,
        dc.content
      FROM document_chunks dc
      JOIN documents d ON d.id = dc.document_id
      WHERE dc.is_active = 1
        AND d.is_active = 1
        AND d.access_level IN (${placeholders})
        ${filters?.documentCategory ? `AND d.document_category = $${accessLevels.length + 1}` : ''}
        ${filters?.businessArea ? `AND d.business_area = $${accessLevels.length + (filters?.documentCategory ? 2 : 1)}` : ''}
    `,
    [
      ...accessLevels,
      ...(filters?.documentCategory ? [filters.documentCategory] : []),
      ...(filters?.businessArea ? [filters.businessArea] : [])
    ]
  );

  return result.rows
    .map((row) => ({
      chunkId: row.id as string,
      score: contentMatchesTopic(row.content as string, topic) ? 0.82 : 0
    }))
    .filter((row) => row.score > 0)
    .slice(0, config.VECTOR_TOP_K);
}

async function chunksByIds(ids: string[], accessLevels: string[]) {
  if (!ids.length) return [];
  const placeholders = ids.map((_, index) => `$${index + 1}`).join(',');
  const accessPlaceholders = accessLevels.map((_, index) => `$${ids.length + index + 1}`).join(',');
  const result = await query(
    `
      SELECT
        dc.id,
        dc.document_id,
        dc.content,
        dc.source_file_name,
        d.document_category,
        d.business_area,
        d.access_level,
        dc.page_number,
        dc.row_number
      FROM document_chunks dc
      JOIN documents d ON d.id = dc.document_id
      WHERE dc.id IN (${placeholders})
        AND dc.is_active = 1
        AND d.is_active = 1
        AND d.access_level IN (${accessPlaceholders})
    `,
    [...ids, ...accessLevels]
  );
  return mapRows(result.rows);
}

async function keywordFallback(queryText: string, accessLevels: string[]) {
  const placeholders = accessLevels.map((_, index) => `$${index + 2}`).join(',');
  const keyword = `%${queryText.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').trim().split(/\s+/).slice(0, 6).join('%')}%`;
  const result = await query(
    `
      SELECT
        dc.id,
        dc.document_id,
        dc.content,
        dc.source_file_name,
        d.document_category,
        d.business_area,
        d.access_level,
        dc.page_number,
        dc.row_number,
        0.35 AS score
      FROM document_chunks dc
      JOIN documents d ON d.id = dc.document_id
      WHERE lower(dc.content) LIKE $1
        AND dc.is_active = 1
        AND d.is_active = 1
        AND d.access_level IN (${placeholders})
      ORDER BY score DESC
      LIMIT ${config.VECTOR_TOP_K}
    `,
    [keyword, ...accessLevels]
  );
  return mapRows(result.rows);
}

function rerankChunks(queryText: string, chunks: RetrievedChunk[], baseScores: Map<string, number>, options: { semanticOnly?: boolean } = {}) {
  if (options.semanticOnly) {
    return chunks
      .map((chunk) => ({ ...chunk, score: baseScores.get(chunk.id) ?? chunk.score ?? 0 }))
      .sort((a, b) => b.score - a.score);
  }
  const terms = importantTerms(queryText);
  const queryTopic = detectQueryTopic(queryText);
  const exactMatches = chunks
    .map((chunk) => ({
      ...chunk,
      score:
        Math.max(baseScores.get(chunk.id) ?? 0, lexicalScore(queryText, chunk.content, terms)) +
        businessIntentBoost(queryText, chunk.content) +
        topicIntentScore(queryTopic, chunk.content)
    }))
    .sort((a, b) => b.score - a.score);

  const top = exactMatches[0];
  if (!top) return [];
  if (queryTopic) {
    const topical = exactMatches.filter((chunk) => contentMatchesTopic(chunk.content, queryTopic));
    if (topical.length) return topical;
  }
  const topLexical = lexicalScore(queryText, top.content, terms);
  if (topLexical >= 0.55) {
    return exactMatches.filter((chunk) => lexicalScore(queryText, chunk.content, terms) >= Math.max(0.35, topLexical - 0.18));
  }
  return exactMatches;
}

type RetrievalTopic =
  | 'hallmark'
  | 'repair'
  | 'collection'
  | 'contact'
  | 'exchange'
  | 'custom'
  | 'appointment'
  | 'diamond'
  | 'making'
  | 'bhandhan'
  | 'stock'
  | 'price'
  | 'policy';

function detectQueryTopic(text: string): RetrievalTopic | null {
  const query = normalizeQueryText(text);
  if (/\b(diamond|heera|heere|clarity|carat|cut|igi|gia)\b/.test(query)) return 'diamond';
  if (/\b(huid|hallmark|bis|purity|pure|asli|original|guarantee|proof|certified|certificate|traceable)\b/.test(query)) return 'hallmark';
  if (/\b(repair|resize|resizing|size|sizing|tight|loose|fitting|fit|polish|cleaning|stone replacement|alter|fix|anguthi)\b/.test(query)) {
    return 'repair';
  }
  if (/\b(wedding|shaadi|shadi|bridal|bride|collection|collections|designs|necklace|bangle|bangles|kada|gents|men|catalog|daily wear|daily use|regular wear|roz|rozana|pehnne|pehne|everyday wear)\b/.test(query)) {
    return 'collection';
  }
  if (/\b(help|support|madad|baat|call|whatsapp|contact|helpline|phone|number)\b/.test(query)) return 'contact';
  if (/\b(exchange|buyback|purana|purane|old|gehne|jewellery dekar|sona dekar)\b/.test(query)) return 'exchange';
  if (/\b(custom|photo|picture|image|apna design|design banwa|banwa sakte)\b/.test(query)) return 'custom';
  if (/\b(appointment|visit|book|booking|showroom visit)\b/.test(query)) return 'appointment';
  if (/\b(making|charge|charges|zero|percentage|percent|gram)\b/.test(query)) return 'making';
  if (/\b(bhandhan|kitty|scheme|savings)\b/.test(query)) return 'bhandhan';
  if (/\b(stock|available|availability)\b/.test(query)) return 'stock';
  if (/\b(price|pricing|amount|quote|quotation|daam|rate|bhav|kitna|kitne|kitni)\b/.test(query)) return 'price';
  if (/\b(return|refund|parking|emi|online|delivery|payment|gst|bill|invoice)\b/.test(query)) return 'policy';
  return null;
}

function topicIntentScore(topic: RetrievalTopic | null, content: string) {
  if (!topic) return 0;
  if (contentMatchesTopic(content, topic)) return 0.55;
  const chunkTopic = detectContentTopic(content);
  if (!chunkTopic) return 0;
  if (topic === 'diamond' && chunkTopic === 'making') return -0.15;
  if (topic === 'making' && chunkTopic === 'diamond') return -0.15;
  return -0.35;
}

function contentMatchesTopic(content: string, topic: RetrievalTopic) {
  return detectContentTopic(content) === topic;
}

function detectContentTopic(content: string): RetrievalTopic | null {
  const lower = content.toLowerCase();
  if (/hallmark|huid|bis|purity traceable/.test(lower)) return 'hallmark';
  if (/product price|rough estimate|quotation|final jewellery price/.test(lower)) return 'price';
  if (/repair resizing|jewellery repair|ring sizing|polishing service|stone replacement|services and care/.test(lower)) return 'repair';
  if (/public collections|collections? listed|bridal edit|kundan glory|luxe gents|mangalam|daily bling|turkish treasure|mohini/.test(lower)) {
    return 'collection';
  }
  if (/general contact|contact and support|call and whatsapp|whatsapp number|public call|customer lead handoff/.test(lower)) return 'contact';
  if (/exchange|buyback|old gold|purana/.test(lower)) return 'exchange';
  if (/custom order|custom jewellery|photo se design|design bana/.test(lower)) return 'custom';
  if (/appointment|showroom visit|visit booking/.test(lower)) return 'appointment';
  if (/diamond jewellery|diamond offer|diamond final pricing|clarity|carat|certificate/.test(lower)) return 'diamond';
  if (/making charges|0\s*% making|per gram|percentage/.test(lower)) return 'making';
  if (/bhandhan|gold\/savings scheme|savings scheme/.test(lower)) return 'bhandhan';
  if (/stock and availability|live stock|availability confirm/.test(lower)) return 'stock';
  if (/payment and policy gaps|return|refund|parking|emi|online order|gst|invoice|bill/.test(lower)) return 'policy';
  return null;
}

function businessIntentBoost(queryText: string, content: string) {
  const query = normalizeQueryText(queryText);
  const lower = content.toLowerCase();
  let boost = 0;
  if (/\b(0|zero)\b/.test(query) && /\b(0\s*%|zero)\b/.test(lower) && /making charges?/i.test(lower)) {
    boost += 0.35;
  }
  if (/\b(0|zero)\b/.test(query) && /all gold jewellery/i.test(lower) && /bhandhan|gold-scheme/i.test(lower)) {
    boost += 0.25;
  }
  if (/making charges?/.test(query) && /owner confirmed answer style|owner confirmed business rule/i.test(lower)) {
    boost += 0.3;
  }
  if (/making charges?/.test(query) && /koi scheme zaroori nahi|scheme ya membership zaroori nahi/i.test(lower)) {
    boost += 0.2;
  }
  if (/\bdiamond\b/.test(query) && /\bdiamond\b/.test(lower)) {
    boost += 0.15;
  }
  if (/\b(per gram|percentage|percent)\b/.test(query) && /\b(per gram|percentage|percent)\b/.test(lower)) {
    boost += 0.15;
  }
  return boost;
}

function lexicalScore(queryText: string, content: string, terms = importantTerms(queryText)) {
  if (!terms.length) return 0;
  const lower = content.toLowerCase();
  const contentTerms = contentTokens(lower);
  let matches = 0;
  for (const term of terms) {
    if (lower.includes(term) || hasFuzzyTerm(term, contentTerms)) matches += 1;
  }
  return Number(Math.min(1, matches / terms.length + (matches > 0 ? 0.2 : 0)).toFixed(3));
}

function importantTerms(text: string) {
  return [
    ...new Set(
      (text.toLowerCase().match(/[a-z0-9]+/g) ?? [])
        .map((term) => typoAliases[term] ?? term)
        .filter((term) => term.length > 2 || /^\d+$/.test(term))
        .filter((term) => !genericSearchTerms.has(term))
    )
  ];
}

const typoAliases: Record<string, string> = {
  adress: 'address',
  addres: 'address',
  kaha: 'address',
  kahan: 'address',
  kha: 'address',
  kahaaha: 'address',
  muj: 'mujhe',
  daliy: 'daily',
  daly: 'daily',
  ware: 'wear',
  wheere: 'where',
  whare: 'where',
  whre: 'where',
  wer: 'where',
  shoroom: 'showroom',
  showrom: 'showroom',
  showrrom: 'showroom',
  showrroms: 'showrooms',
  shwroom: 'showroom',
  shwrooms: 'showrooms',
  locaton: 'location',
  loction: 'location',
  nearst: 'nearest'
};

function isShowroomListQuery(text: string) {
  const normalized = normalizeQueryText(text);
  const hasShowroom = /\b(showroom|showrooms|store|stores|branch|branches)\b/.test(normalized);
  const hasKnownLocation = showroomLocationTerms(text).length > 0;
  const asksLocation =
    /\b(kaha|kahan|where|location|locations|address|addresses|detail|details|info|information|list|all|sare|saare|sab|kaun|kon|batao|btao|dikhao|show)\b/.test(normalized) ||
    normalized.includes('kaha kaha');
  return (hasShowroom && (asksLocation || hasKnownLocation)) || (asksLocation && hasKnownLocation);
}

function normalizeQueryText(text: string) {
  const romanized = romanizeKnownTerms(text.toLowerCase());
  return (romanized.match(/[a-z0-9]+/g) ?? [])
    .map((term) => typoAliases[term] ?? term)
    .join(' ');
}

function romanizeKnownTerms(text: string) {
  return text
    .replace(/दिल्ली|दिल्लि/g, ' delhi ')
    .replace(/चंडीगढ़|चंडीगढ़|चण्डीगढ़|चण्डीगढ़/g, ' chandigarh ')
    .replace(/मणिमाजरा|मनिमाजरा/g, ' manimajra ')
    .replace(/लाजपत/g, ' lajpat ')
    .replace(/राजौरी/g, ' rajouri ')
    .replace(/पीतमपुरा|पितमपुरा/g, ' pitampura ');
}

function showroomLocationTerms(text: string) {
  const normalized = normalizeQueryText(text);
  const terms: string[] = [];
  const groups = [
    { triggers: ['delhi', 'new delhi', 'dilli'], matches: ['delhi', 'lajpat', 'rajouri', 'pitampura'] },
    { triggers: ['chandigarh'], matches: ['chandigarh'] },
    { triggers: ['manimajra', 'nac', 'panchkula'], matches: ['manimajra'] },
    { triggers: ['lajpat'], matches: ['lajpat'] },
    { triggers: ['rajouri'], matches: ['rajouri'] },
    { triggers: ['pitampura', 'pittampura'], matches: ['pitampura'] },
    { triggers: ['mohali'], matches: ['mohali'] },
    { triggers: ['noida'], matches: ['noida'] },
    { triggers: ['gurgaon', 'gurugram'], matches: ['gurgaon', 'gurugram'] }
  ];
  for (const group of groups) {
    if (group.triggers.some((trigger) => normalized.includes(trigger))) terms.push(...group.matches);
  }
  return [...new Set(terms)];
}

function contentTokens(text: string) {
  return [...new Set(text.match(/[a-z0-9]+/g) ?? [])].filter((term) => term.length > 2);
}

function hasFuzzyTerm(term: string, candidates: string[]) {
  if (term.length < 5) return false;
  const maxDistance = term.length >= 9 ? 2 : 1;
  return candidates.some((candidate) => {
    if (Math.abs(candidate.length - term.length) > maxDistance) return false;
    if (candidate[0] !== term[0]) return false;
    return editDistanceAtMost(term, candidate, maxDistance);
  });
}

function editDistanceAtMost(a: string, b: string, maxDistance: number) {
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    let rowMin = current[0];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      current[j] = value;
      rowMin = Math.min(rowMin, value);
    }
    if (rowMin > maxDistance) return false;
    previous.splice(0, previous.length, ...current);
  }
  return previous[b.length] <= maxDistance;
}

const genericSearchTerms = new Set([
  'tell',
  'give',
  'show',
  'showroom',
  'showrooms',
  'address',
  'phone',
  'number',
  'batao',
  'kya',
  'hai',
  'ke',
  'ka',
  'ki',
  'the',
  'and',
  'for',
  'customer',
  'customers',
  'mujhe',
  'chahiye'
]);

function mapRows(rows: any[]): RetrievedChunk[] {
  return rows.map((row) => ({
    id: row.id,
    documentId: row.document_id,
    content: row.content,
    score: Number(row.score ?? 0),
    sourceFileName: row.source_file_name,
    documentCategory: row.document_category,
    businessArea: row.business_area,
    accessLevel: row.access_level,
    pageNumber: row.page_number,
    rowNumber: row.row_number
  }));
}
