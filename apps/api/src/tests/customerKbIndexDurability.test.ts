import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const configMock = vi.hoisted(() => ({
  CHROMA_PATH: '',
  KB_HYBRID_ALPHA: 0.6,
  KB_MIN_CONFIDENCE: 0.45,
  KB_TOP_K: 5
}));

vi.mock('../config.js', () => ({ config: configMock }));
vi.mock('../services/embeddingService.js', () => ({
  currentEmbeddingMetadata: () => ({
    embedding_provider: 'transformers',
    embedding_model: 'durability-test-model',
    embedding_dimensions: 3,
    embedding_signature: 'durability-test-signature'
  }),
  embedText: async () => [0.5, 0.25, 0.125]
}));

let temporaryRoot = '';

beforeEach(async () => {
  temporaryRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'sunaar-customer-kb-durability-'));
  configMock.CHROMA_PATH = temporaryRoot;
  vi.resetModules();
});

afterEach(async () => {
  vi.restoreAllMocks();
  await fs.rm(temporaryRoot, { recursive: true, force: true });
});

describe('customer KB index durability', () => {
  it.each([
    ['truncated JSON', '{"version":'],
    ['schema-invalid JSON', JSON.stringify({ version: 'invalid', records: 'not-an-array' })]
  ])('rebuilds a %s index instead of crashing startup', async (_label, invalidIndex) => {
    const service = await import('../services/customerKbService.js');
    await service.buildCustomerKbIndex();
    const indexPath = customerIndexPath();
    await fs.writeFile(indexPath, invalidIndex, 'utf8');

    vi.resetModules();
    const restartedService = await import('../services/customerKbService.js');
    await expect(restartedService.loadCustomerKbIndex()).resolves.toBeNull();
    const ensured = await restartedService.ensureCustomerKbIndex();
    const stored = JSON.parse(await fs.readFile(indexPath, 'utf8')) as {
      embedding: { signature?: string };
      records: unknown[];
    };

    expect(ensured.rebuilt).toBe(true);
    expect(ensured.health.status).toBe('active');
    expect(stored.embedding.signature).toBe('durability-test-signature');
    expect(stored.records.length).toBeGreaterThan(0);
  });

  it('rolls back a failed Windows-style replacement and keeps the prior good index readable', async () => {
    const service = await import('../services/customerKbService.js');
    await service.buildCustomerKbIndex();
    const indexPath = customerIndexPath();
    const priorBytes = await fs.readFile(indexPath, 'utf8');
    const originalRename = fs.rename.bind(fs);
    let temporaryPublishAttempts = 0;

    vi.spyOn(fs, 'rename').mockImplementation(async (from, to) => {
      const source = from.toString();
      const destination = to.toString();
      if (source.endsWith('.tmp') && path.resolve(destination) === path.resolve(indexPath)) {
        temporaryPublishAttempts += 1;
        if (temporaryPublishAttempts === 1) throw errno('EPERM');
        if (temporaryPublishAttempts === 2) throw errno('EIO');
      }
      await originalRename(from, to);
    });

    await expect(service.buildCustomerKbIndex()).rejects.toMatchObject({ code: 'EIO' });
    vi.restoreAllMocks();

    expect(await fs.readFile(indexPath, 'utf8')).toBe(priorBytes);
    expect((await fs.readdir(temporaryRoot)).filter((name) => name.endsWith('.tmp') || name.endsWith('.bak'))).toEqual(
      []
    );

    vi.resetModules();
    const restartedService = await import('../services/customerKbService.js');
    const recovered = await restartedService.loadCustomerKbIndex();
    expect(recovered?.embedding.signature).toBe('durability-test-signature');
    expect(recovered?.records.length).toBeGreaterThan(0);
  });

  it('recovers the prior good index after an interruption leaves only the replacement backup', async () => {
    const service = await import('../services/customerKbService.js');
    await service.buildCustomerKbIndex();
    const indexPath = customerIndexPath();
    const priorBytes = await fs.readFile(indexPath, 'utf8');
    const backupPath = `${indexPath}.${process.pid}.interrupted.bak`;
    await fs.rename(indexPath, backupPath);

    vi.resetModules();
    const restartedService = await import('../services/customerKbService.js');
    const recovered = await restartedService.loadCustomerKbIndex();

    expect(recovered?.embedding.signature).toBe('durability-test-signature');
    expect(recovered?.records.length).toBeGreaterThan(0);
    expect(await fs.readFile(indexPath, 'utf8')).toBe(priorBytes);
    await expect(fs.stat(backupPath)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('still invalidates a structurally valid index with incompatible embedding metadata', async () => {
    const service = await import('../services/customerKbService.js');
    await service.buildCustomerKbIndex();
    const indexPath = customerIndexPath();
    const stored = JSON.parse(await fs.readFile(indexPath, 'utf8')) as {
      embedding: { signature?: string };
    };
    stored.embedding.signature = 'different-signature';
    await fs.writeFile(indexPath, JSON.stringify(stored), 'utf8');

    vi.resetModules();
    const restartedService = await import('../services/customerKbService.js');
    await expect(restartedService.loadCustomerKbIndex()).resolves.toBeNull();
  });
});

function customerIndexPath() {
  return path.join(temporaryRoot, 'sunaar_kb_questions.json');
}

function errno(code: string) {
  return Object.assign(new Error(`simulated ${code}`), { code });
}
