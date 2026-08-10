import fs from 'node:fs/promises';
import path from 'node:path';
import { parse as parseCsv } from 'csv-parse/sync';
import mammoth from 'mammoth';
import pdf from 'pdf-parse';
import xlsx from '../utils/xlsx.js';
import { AppError } from '../utils/errors.js';
import type { Chunk } from './chunkService.js';

export const allowedExtensions = new Set(['.pdf', '.csv', '.xlsx', '.xls', '.json', '.txt', '.md', '.docx']);

export async function extractFile(filePath: string, originalName: string): Promise<Chunk[]> {
  const extension = path.extname(originalName).toLowerCase();
  if (!allowedExtensions.has(extension)) {
    throw new AppError(400, 'Unsupported file type', 'UNSUPPORTED_FILE_TYPE');
  }

  if (extension === '.pdf') {
    const buffer = await fs.readFile(filePath);
    const result = await pdf(buffer);
    return [{ content: result.text }];
  }

  if (extension === '.docx') {
    const result = await mammoth.extractRawText({ path: filePath });
    return [{ content: result.value }];
  }

  if (extension === '.csv') {
    const text = await fs.readFile(filePath, 'utf8');
    const records = parseCsv(text, { columns: true, skip_empty_lines: true });
    return records.map((record: Record<string, unknown>, index: number) => ({
      rowNumber: index + 2,
      content: Object.entries(record)
        .map(([key, value]) => `${key}: ${String(value ?? '')}`)
        .join('\n')
    }));
  }

  if (extension === '.xlsx' || extension === '.xls') {
    const workbook = xlsx.readFile(filePath);
    const chunks: Chunk[] = [];
    for (const sheetName of workbook.SheetNames) {
      const rows = xlsx.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[sheetName] ?? {});
      rows.forEach((row, index) => {
        chunks.push({
          rowNumber: index + 2,
          content: `Sheet: ${sheetName}\n${Object.entries(row)
            .map(([key, value]) => `${key}: ${String(value ?? '')}`)
            .join('\n')}`
        });
      });
    }
    return chunks;
  }

  if (extension === '.json') {
    const json = JSON.parse(await fs.readFile(filePath, 'utf8')) as unknown;
    return [{ content: JSON.stringify(json, null, 2) }];
  }

  return [{ content: await fs.readFile(filePath, 'utf8') }];
}
