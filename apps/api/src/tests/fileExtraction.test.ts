import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import xlsx from '../utils/xlsx.js';
import { allowedExtensions, extractFile } from '../services/fileExtractionService.js';

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe('file upload validation', () => {
  it('blocks unsafe extensions', () => {
    expect(allowedExtensions.has('.exe')).toBe(false);
  });

  it('allows document formats', () => {
    expect(allowedExtensions.has('.pdf')).toBe(true);
    expect(allowedExtensions.has('.xlsx')).toBe(true);
  });

  it.each([
    ['xlsx', 'xlsx'],
    ['xls', 'biff8']
  ] as const)('extracts spreadsheet rows from a real .%s workbook', async (extension, bookType) => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sunaar-sheet-'));
    tempDirs.push(dir);
    const filePath = path.join(dir, `customers.${extension}`);
    const workbook = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(
      workbook,
      xlsx.utils.json_to_sheet([{ name: 'Aman', city: 'Delhi', requirement: 'gold ring' }]),
      'Customers'
    );
    xlsx.writeFile(workbook, filePath, { bookType });

    const chunks = await extractFile(filePath, path.basename(filePath));

    expect(chunks).toHaveLength(1);
    expect(chunks[0]?.content).toContain('Sheet: Customers');
    expect(chunks[0]?.content).toContain('name: Aman');
    expect(chunks[0]?.content).toContain('city: Delhi');
  });
});
