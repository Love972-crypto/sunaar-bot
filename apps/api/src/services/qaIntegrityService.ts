import crypto from 'node:crypto';
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';

export type QaSourceFileFingerprint = {
  path: string;
  bytes: number;
  sha256: string;
};

export type QaSourceFingerprint = {
  algorithm: 'sha256';
  value: string;
  fileCount: number;
  files: QaSourceFileFingerprint[];
};

export type QaArtifactFingerprint = {
  path: string;
  bytes: number;
  sha256: string;
};

export type QaIntegrityManifest = {
  schemaVersion: 1;
  generatedAt: string;
  round: string;
  qaSchemaVersion: number;
  sourceFingerprint: QaSourceFingerprint;
  generatorSha256: string;
  casePlanSha256: string;
  artifacts: Record<string, QaArtifactFingerprint>;
};

export function resolveObservedQaRoute(input: {
  backgroundRoute?: string | null;
  resolvedIntent?: string | null;
  templateIntent?: string | null;
}) {
  if (input.backgroundRoute && input.backgroundRoute !== 'public_template_brain') {
    return input.backgroundRoute;
  }
  return input.resolvedIntent ?? input.templateIntent ?? 'public_template_brain_unclassified';
}

const INCLUDED_DATA_EXTENSIONS = new Set(['.json', '.jsonl']);
const INCLUDED_SOURCE_EXTENSIONS = new Set(['.ts', '.sql', '.json', '.jsonl']);
const INCLUDED_WEB_EXTENSIONS = new Set(['.ts', '.tsx', '.css', '.json', '.html']);
const EXCLUDED_DATA_DIRECTORIES = new Set(['chroma', 'model-cache', 'python-packages', 'uploads']);

export function sha256Text(value: string | Buffer) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export async function fingerprintFile(filePath: string): Promise<QaArtifactFingerprint> {
  const hash = crypto.createHash('sha256');
  await new Promise<void>((resolve, reject) => {
    const stream = createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.once('error', reject);
    stream.once('end', resolve);
  });
  const stat = await fs.stat(filePath);
  return {
    path: path.resolve(filePath),
    bytes: stat.size,
    sha256: hash.digest('hex')
  };
}

export async function computeQaSourceFingerprint(projectRoot: string): Promise<QaSourceFingerprint> {
  const absoluteRoot = path.resolve(projectRoot);
  const files = new Set<string>();
  await collectIncludedFiles(path.join(absoluteRoot, 'apps', 'api', 'src'), files, INCLUDED_SOURCE_EXTENSIONS);
  await collectIncludedFiles(path.join(absoluteRoot, 'apps', 'api', 'migrations'), files, INCLUDED_SOURCE_EXTENSIONS);
  await collectIncludedFiles(path.join(absoluteRoot, 'apps', 'web', 'src'), files, INCLUDED_WEB_EXTENSIONS);
  await collectIncludedFiles(path.join(absoluteRoot, 'data'), files, INCLUDED_DATA_EXTENSIONS, EXCLUDED_DATA_DIRECTORIES);

  for (const relativePath of [
    'package.json',
    'package-lock.json',
    '.env.example',
    'Dockerfile',
    'docker-compose.yml',
    'apps/api/package.json',
    'apps/api/tsconfig.json',
    'apps/api/vitest.config.ts',
    'apps/web/index.html',
    'apps/web/package.json',
    'apps/web/tsconfig.json',
    'apps/web/vite.config.ts'
  ]) {
    const candidate = path.join(absoluteRoot, relativePath);
    if (await exists(candidate)) files.add(candidate);
  }

  const fingerprints: QaSourceFileFingerprint[] = [];
  for (const filePath of [...files].sort((left, right) => normalizeRelative(absoluteRoot, left).localeCompare(normalizeRelative(absoluteRoot, right)))) {
    const content = await fs.readFile(filePath);
    fingerprints.push({
      path: normalizeRelative(absoluteRoot, filePath),
      bytes: content.byteLength,
      sha256: sha256Text(content)
    });
  }

  const value = sha256Text(
    fingerprints.map((file) => `${file.path}\0${file.bytes}\0${file.sha256}`).join('\n')
  );
  return {
    algorithm: 'sha256',
    value,
    fileCount: fingerprints.length,
    files: fingerprints
  };
}

export async function verifyArtifactFingerprint(expected: QaArtifactFingerprint) {
  const actual = await fingerprintFile(expected.path);
  return {
    valid: actual.sha256 === expected.sha256 && actual.bytes === expected.bytes,
    actual
  };
}

async function collectIncludedFiles(
  directory: string,
  target: Set<string>,
  extensions: Set<string>,
  excludedDirectories: ReadonlySet<string> = new Set()
) {
  if (!(await exists(directory))) return;
  const entries = await fs.readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (excludedDirectories.has(entry.name)) continue;
      await collectIncludedFiles(entryPath, target, extensions, excludedDirectories);
      continue;
    }
    if (!entry.isFile()) continue;
    if (!extensions.has(path.extname(entry.name).toLowerCase())) continue;
    if (/\.sqlite(?:-(?:wal|shm))?$/i.test(entry.name)) continue;
    target.add(entryPath);
  }
}

async function exists(filePath: string) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

function normalizeRelative(root: string, filePath: string) {
  return path.relative(root, filePath).replace(/\\/g, '/');
}
