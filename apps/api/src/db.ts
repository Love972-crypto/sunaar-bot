import fs from 'node:fs';
import path from 'node:path';
import { AsyncLocalStorage } from 'node:async_hooks';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';
import { resolveProjectPath } from './utils/paths.js';

if (config.DATABASE_PROVIDER !== 'sqlite') {
  throw new Error(`DATABASE_PROVIDER='${config.DATABASE_PROVIDER}' is not implemented; this build only supports sqlite.`);
}

export type QueryRow = Record<string, any>;
export interface QueryResult<T extends QueryRow = QueryRow> {
  rows: T[];
  rowCount: number;
}

const dbPath = resolveProjectPath(config.SQLITE_DB_PATH);
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const sqlite = new DatabaseSync(dbPath);
sqlite.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');

const txContext = new AsyncLocalStorage<boolean>();
let activeTransaction = false;

export async function query<T extends QueryRow = QueryRow>(text: string, params: unknown[] = []): Promise<QueryResult<T>> {
  if (activeTransaction && !txContext.getStore()) {
    await txChain.catch(() => undefined);
  }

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

let txChain: Promise<unknown> = Promise.resolve();

export async function withTransaction<T>(fn: (client: { query: typeof query }) => Promise<T>): Promise<T> {
  if (txContext.getStore()) {
    throw new Error('Nested transactions are not supported by the SQLite adapter.');
  }

  const run = async (): Promise<T> => txContext.run(true, async () => {
    activeTransaction = true;
    let transactionOpen = false;
    try {
      sqlite.exec('BEGIN');
      transactionOpen = true;
      const result = await fn({ query });
      sqlite.exec('COMMIT');
      transactionOpen = false;
      return result;
    } catch (error) {
      if (transactionOpen) {
        try {
          sqlite.exec('ROLLBACK');
        } catch {
          // Preserve the original transaction failure.
        }
      }
      throw error;
    } finally {
      activeTransaction = false;
    }
  });
  const result = txChain.then(run, run);
  txChain = result.catch(() => undefined);
  return result;
}

export async function closeDb() {
  sqlite.close();
}

function normalizeSql(text: string) {
  // Keep boolean/date literals as bound params; this shim rewrites tokens outside a full SQL parser.
  return text
    .replace(/\$(\d+)/g, '?$1')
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
