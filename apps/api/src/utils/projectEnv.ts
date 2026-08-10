import path from 'node:path';
import dotenv from 'dotenv';
import { resolveProjectPath } from './paths.js';

type LoadProjectEnvOptions = {
  projectRoot?: string;
  processEnv?: Record<string, string>;
};

export function loadProjectEnv(options: LoadProjectEnvOptions = {}) {
  const projectRoot = options.projectRoot ?? resolveProjectPath('.');
  const processEnv = options.processEnv ?? (process.env as Record<string, string>);

  dotenv.config({ path: path.join(projectRoot, '.env'), processEnv });
  dotenv.config({ path: path.join(projectRoot, 'apps', 'api', '.env'), processEnv, override: true });

  return processEnv;
}
