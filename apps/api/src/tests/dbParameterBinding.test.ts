import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const configMock = vi.hoisted(() => ({ DATABASE_PROVIDER: 'sqlite', SQLITE_DB_PATH: '' }));
vi.mock('../config.js', () => ({ config: configMock }));

let temporaryRoot = '';
let db: typeof import('../db.js') | null = null;

describe('SQLite PostgreSQL-style parameter binding shim', () => {
  beforeEach(async () => {
    vi.resetModules();
    temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sunaar-db-bindings-'));
    configMock.SQLITE_DB_PATH = path.join(temporaryRoot, 'bindings.sqlite');
    db = await import('../db.js');
    await db.query('CREATE TABLE binding_probe(id TEXT PRIMARY KEY, first_value TEXT, second_value TEXT)');
    await db.query('INSERT INTO binding_probe(id, first_value, second_value) VALUES ($1, $2, $3)', [
      'row-1',
      'initial-first',
      'initial-second'
    ]);
  });

  afterEach(async () => {
    await db?.closeDb().catch(() => undefined);
    db = null;
    fs.rmSync(temporaryRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });

  it('preserves ordinal placeholders when SQL references them out of order', async () => {
    await db!.query(
      'UPDATE binding_probe SET first_value = $2, second_value = $3 WHERE id = $1',
      ['row-1', 'updated-first', 'updated-second']
    );

    const result = await db!.query<{ id: string; first_value: string; second_value: string }>(
      'SELECT id, first_value, second_value FROM binding_probe WHERE id = $1',
      ['row-1']
    );
    expect(result.rows[0]).toEqual({
      id: 'row-1',
      first_value: 'updated-first',
      second_value: 'updated-second'
    });
  });

  it('binds repeated numbered placeholders to the same original argument', async () => {
    const result = await db!.query<{ first_value: string; second_value: string; repeated_second: string }>(
      'SELECT $1 AS first_value, $2 AS second_value, $2 AS repeated_second',
      ['alpha', 'beta']
    );

    expect(result.rows[0]).toEqual({ first_value: 'alpha', second_value: 'beta', repeated_second: 'beta' });
  });

  it('rejects nested transactions immediately without deadlocking the outer transaction', async () => {
    await db!.withTransaction(async (client) => {
      await client.query('UPDATE binding_probe SET first_value = $2 WHERE id = $1', ['row-1', 'outer-update']);
      await expect(db!.withTransaction(async () => undefined)).rejects.toThrow('Nested transactions are not supported');
    });

    const result = await db!.query<{ first_value: string }>('SELECT first_value FROM binding_probe WHERE id = $1', ['row-1']);
    expect(result.rows[0]?.first_value).toBe('outer-update');
  });

  it('does not leave the adapter blocked when BEGIN itself fails', async () => {
    db!.sqlite.exec('BEGIN');
    await expect(db!.withTransaction(async () => undefined)).rejects.toThrow();
    db!.sqlite.exec('ROLLBACK');

    await db!.withTransaction(async (client) => {
      await client.query('UPDATE binding_probe SET second_value = $2 WHERE id = $1', ['row-1', 'recovered']);
    });
    const result = await db!.query<{ second_value: string }>('SELECT second_value FROM binding_probe WHERE id = $1', ['row-1']);
    expect(result.rows[0]?.second_value).toBe('recovered');
  });
});
