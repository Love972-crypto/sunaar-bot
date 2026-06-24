import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';
import { resolveProjectPath } from './utils/paths.js';

export type QueryRow = Record<string, any>;
export interface QueryResult<T extends QueryRow = QueryRow> {
  rows: T[];
  rowCount: number;
}

const dbPath = resolveProjectPath(config.SQLITE_DB_PATH);
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const sqlite = new DatabaseSync(dbPath);
sqlite.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');

export async function query<T extends QueryRow = QueryRow>(text: string, params: unknown[] = []): Promise<QueryResult<T>> {
  const sql = normalizeSql(text);
  const values = params.map(normalizeParam);
  const statement = sqlite.prepare(sql);
  const isReturning = /\breturning\b/i.test(sql);
  const isSelect = /^\s*(select|with|pragma)\b/i.test(sql);

  if (isSelect || isReturning) {
    const rows = statement.all(...values) as T[];
    return { rows, rowCount: rows.length };
  }

  const result = statement.run(...values);
  return { rows: [], rowCount: Number(result.changes ?? 0) };
}

export async function withTransaction<T>(fn: (client: { query: typeof query }) => Promise<T>) {
  sqlite.exec('BEGIN');
  try {
    const result = await fn({ query });
    sqlite.exec('COMMIT');
    return result;
  } catch (error) {
    sqlite.exec('ROLLBACK');
    throw error;
  }
}

export async function closeDb() {
  sqlite.close();
}

function normalizeSql(text: string) {
  return text
    .replace(/\$(\d+)/g, '?')
    .replace(/::jsonb/g, '')
    .replace(/::date/g, '')
    .replace(/\bnow\(\)/gi, "datetime('now')")
    .replace(/\btrue\b/gi, '1')
    .replace(/\bfalse\b/gi, '0');
}

function normalizeParam(value: unknown) {
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value instanceof Date) return value.toISOString();
  if (value === undefined) return null;
  return value as any;
}
