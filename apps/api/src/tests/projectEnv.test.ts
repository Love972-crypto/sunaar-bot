import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadProjectEnv } from '../utils/projectEnv.js';

const cleanupPaths: string[] = [];

afterEach(() => {
  for (const cleanupPath of cleanupPaths.splice(0)) {
    fs.rmSync(cleanupPath, { recursive: true, force: true });
  }
});

describe('project env loader', () => {
  it('loads root env and lets apps/api env override it using the API runtime precedence', () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sunaar-project-env-'));
    cleanupPaths.push(projectRoot);
    fs.mkdirSync(path.join(projectRoot, 'apps', 'api'), { recursive: true });
    fs.writeFileSync(path.join(projectRoot, '.env'), 'ROOT_ONLY=root\nSHARED=root\nSHELL_VALUE=root-file\n');
    fs.writeFileSync(path.join(projectRoot, 'apps', 'api', '.env'), 'API_ONLY=api\nSHARED=api\nSHELL_VALUE=api-file\n');

    const processEnv: Record<string, string> = { SHELL_VALUE: 'shell' };
    const loaded = loadProjectEnv({ projectRoot, processEnv });

    expect(loaded).toMatchObject({
      ROOT_ONLY: 'root',
      API_ONLY: 'api',
      SHARED: 'api',
      SHELL_VALUE: 'api-file'
    });
  });
});
