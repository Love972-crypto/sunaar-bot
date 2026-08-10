import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  computeQaSourceFingerprint,
  fingerprintFile,
  resolveObservedQaRoute,
  sha256Text,
  verifyArtifactFingerprint
} from '../services/qaIntegrityService.js';

const temporaryDirectories = new Set<string>();

afterEach(async () => {
  await Promise.all(
    [...temporaryDirectories].map((directory) => fs.rm(directory, { recursive: true, force: true }))
  );
  temporaryDirectories.clear();
});

describe('QA integrity service', () => {
  it('uses the answer-emitted intent before a template fallback classification', () => {
    expect(
      resolveObservedQaRoute({
        backgroundRoute: 'public_template_brain',
        resolvedIntent: 'sensitive',
        templateIntent: null
      })
    ).toBe('sensitive');
    expect(
      resolveObservedQaRoute({
        backgroundRoute: 'public_template_brain',
        resolvedIntent: null,
        templateIntent: 'showroom'
      })
    ).toBe('showroom');
    expect(
      resolveObservedQaRoute({
        backgroundRoute: 'rag_fallback',
        resolvedIntent: 'sensitive',
        templateIntent: 'showroom'
      })
    ).toBe('rag_fallback');
  });

  it('hashes deterministically, fingerprints bytes, and detects artifact tampering', async () => {
    const directory = await makeTemporaryDirectory();
    const artifactPath = path.join(directory, 'answers.json');
    const original = '{"answer":"clean"}\n';
    await fs.writeFile(artifactPath, original, 'utf8');

    expect(sha256Text('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256Text(Buffer.from('abc'))).toBe(sha256Text('abc'));

    const fingerprint = await fingerprintFile(artifactPath);
    expect(fingerprint).toEqual({
      path: path.resolve(artifactPath),
      bytes: Buffer.byteLength(original),
      sha256: sha256Text(original)
    });
    await expect(verifyArtifactFingerprint(fingerprint)).resolves.toMatchObject({ valid: true });

    await fs.writeFile(artifactPath, '{"answer":"tampered"}\n', 'utf8');
    const verification = await verifyArtifactFingerprint(fingerprint);
    expect(verification.valid).toBe(false);
    expect(verification.actual.sha256).not.toBe(fingerprint.sha256);
  });

  it('builds a stable, sorted source fingerprint from only supported project files', async () => {
    const projectRoot = await makeTemporaryDirectory();
    const includedFiles: Record<string, string> = {
      'apps/api/migrations/001_init.sql': 'create table qa (id integer);\n',
      'apps/api/package.json': '{"name":"fixture-api"}\n',
      'apps/api/src/a.json': '{"schema":3}\n',
      'apps/api/src/z.ts': 'export const z = 1;\n',
      'apps/api/tsconfig.json': '{"compilerOptions":{}}\n',
      'apps/api/vitest.config.ts': 'export default {};\n',
      'apps/web/index.html': '<main id="root"></main>\n',
      'apps/web/package.json': '{"name":"fixture-web"}\n',
      'apps/web/src/app.css': ':root { color: black; }\n',
      'apps/web/src/app.tsx': 'export const App = () => null;\n',
      'apps/web/tsconfig.json': '{"compilerOptions":{}}\n',
      'apps/web/vite.config.ts': 'export default {};\n',
      'data/catalog.jsonl': '{"id":1}\n',
      '.env.example': 'NODE_ENV=production\n',
      'Dockerfile': 'FROM node:24\n',
      'docker-compose.yml': 'services: {}\n',
      'package-lock.json': '{"lockfileVersion":3}\n',
      'package.json': '{"name":"fixture"}\n'
    };
    for (const [relativePath, content] of Object.entries(includedFiles)) {
      await writeProjectFile(projectRoot, relativePath, content);
    }
    await writeProjectFile(projectRoot, 'apps/api/src/notes.md', 'ignored\n');
    await writeProjectFile(projectRoot, 'data/export.csv', 'ignored\n');
    await writeProjectFile(projectRoot, 'data/model-cache/runtime.json', '{"ignored":true}\n');
    await writeProjectFile(projectRoot, 'data/python-packages/package.json', '{"ignored":true}\n');
    await writeProjectFile(projectRoot, 'data/chroma/generated-index.json', '{"ignored":true}\n');
    await writeProjectFile(projectRoot, 'data/uploads/runtime-document.json', '{"ignored":true}\n');

    const first = await computeQaSourceFingerprint(projectRoot);
    const second = await computeQaSourceFingerprint(projectRoot);
    const expectedPaths = Object.keys(includedFiles).sort((left, right) => left.localeCompare(right));

    expect(second).toEqual(first);
    expect(first.algorithm).toBe('sha256');
    expect(first.fileCount).toBe(expectedPaths.length);
    expect(first.files.map((file) => file.path)).toEqual(expectedPaths);
    expect(first.files.every((file) => !file.path.includes('\\'))).toBe(true);
    expect(first.value).toBe(
      sha256Text(first.files.map((file) => `${file.path}\0${file.bytes}\0${file.sha256}`).join('\n'))
    );

    await writeProjectFile(projectRoot, 'apps/api/src/notes.md', 'still ignored\n');
    expect((await computeQaSourceFingerprint(projectRoot)).value).toBe(first.value);

    await writeProjectFile(projectRoot, 'apps/api/src/z.ts', 'export const z = 2;\n');
    expect((await computeQaSourceFingerprint(projectRoot)).value).not.toBe(first.value);
  });
});

async function makeTemporaryDirectory() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'sunaar-qa-integrity-'));
  temporaryDirectories.add(directory);
  return directory;
}

async function writeProjectFile(projectRoot: string, relativePath: string, content: string) {
  const filePath = path.join(projectRoot, relativePath);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content, 'utf8');
}
