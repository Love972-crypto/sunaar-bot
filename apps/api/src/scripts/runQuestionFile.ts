import fs from 'node:fs/promises';
import path from 'node:path';
import { handleChat } from '../services/chatService.js';

type Row = {
  no: number;
  question: string;
  answer: string;
  confidence: number;
  sources: string;
  lead_capture_required: boolean;
  whatsapp_handoff_available: boolean;
};

function csvCell(value: unknown) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

function toCsv(rows: Row[]) {
  const headers: Array<keyof Row> = [
    'no',
    'question',
    'answer',
    'confidence',
    'sources',
    'lead_capture_required',
    'whatsapp_handoff_available'
  ];
  return [
    headers.map(csvCell).join(','),
    ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(','))
  ].join('\n');
}

async function main() {
  const [inputPath, csvOut, jsonOut] = process.argv.slice(2);
  if (!inputPath || !csvOut || !jsonOut) {
    throw new Error('Usage: tsx src/scripts/runQuestionFile.ts <questions.txt> <answers.csv> <answers.json>');
  }

  const questions = (await fs.readFile(inputPath, 'utf8'))
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const rows: Row[] = [];
  for (const [index, question] of questions.entries()) {
    const response = await handleChat({ mode: 'public', message: question });
    rows.push({
      no: index + 1,
      question,
      answer: response.answer,
      confidence: response.confidence,
      sources: response.source_documents.map((source) => source.source_file_name ?? source.chunk_id).filter(Boolean).join('; '),
      lead_capture_required: Boolean(response.lead_capture_required),
      whatsapp_handoff_available: Boolean(response.whatsapp_handoff_available)
    });
    if ((index + 1) % 100 === 0) {
      console.log(`Answered ${index + 1}/${questions.length}`);
    }
  }

  await fs.mkdir(path.dirname(csvOut), { recursive: true });
  await fs.writeFile(csvOut, toCsv(rows), 'utf8');
  await fs.writeFile(jsonOut, JSON.stringify(rows, null, 2), 'utf8');
  console.log(`Wrote ${csvOut}`);
  console.log(`Wrote ${jsonOut}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
