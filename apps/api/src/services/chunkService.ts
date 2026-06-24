import crypto from 'node:crypto';

export interface Chunk {
  content: string;
  pageNumber?: number;
  rowNumber?: number;
}

export function cleanText(text: string) {
  return text.replace(/\r/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

export function chunkText(text: string, maxChars = 1400, overlap = 180): Chunk[] {
  const cleaned = cleanText(text);
  if (!cleaned) return [];
  const sourceSections = splitSourceSections(cleaned);
  if (sourceSections.length > 1) return dedupeChunks(sourceSections.map((content) => ({ content })));
  const paragraphs = cleaned.split(/\n{2,}/);
  const chunks: Chunk[] = [];
  let current = '';

  for (const paragraph of paragraphs) {
    if ((current + '\n\n' + paragraph).trim().length <= maxChars) {
      current = (current ? `${current}\n\n${paragraph}` : paragraph).trim();
      continue;
    }

    if (current) chunks.push({ content: current });
    if (paragraph.length <= maxChars) {
      current = paragraph;
      continue;
    }

    for (let start = 0; start < paragraph.length; start += maxChars - overlap) {
      chunks.push({ content: paragraph.slice(start, start + maxChars).trim() });
    }
    current = '';
  }

  if (current) chunks.push({ content: current });
  return dedupeChunks(chunks);
}

function splitSourceSections(text: string) {
  const sections = text
    .split(/\n(?=Source:\s*)/g)
    .map((section) => section.trim())
    .filter(Boolean);
  if (sections.length <= 1) return [];
  const first = sections[0];
  if (!/^Source:/i.test(first) && sections[1]) {
    sections[1] = `${first}\n\n${sections[1]}`;
    return sections.slice(1);
  }
  return sections;
}

export function hashContent(content: string) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

function dedupeChunks(chunks: Chunk[]) {
  const seen = new Set<string>();
  return chunks.filter((chunk) => {
    const hash = hashContent(chunk.content);
    if (seen.has(hash)) return false;
    seen.add(hash);
    return true;
  });
}
