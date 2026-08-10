import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config.js';
import { query } from '../db.js';
import { validateAcceptedQaSummary, type AcceptedQaSummary } from './learningDatasetService.js';
import { getActiveShadowLearningModelId } from './learningModelRegistryService.js';
import { resolveProjectPath } from '../utils/paths.js';

type AutomationTrigger = 'manual' | 'startup' | 'interval';

type LearningAutomationController = {
  enabled: boolean;
  runNow: () => Promise<LearningAutomationResult>;
  stop: () => Promise<void>;
};

export type LearningAutomationResult = {
  status: 'completed' | 'failed' | 'skipped';
  runId: string | null;
  artifactDir?: string;
  modelId?: string | null;
  reason?: string;
};

let inFlight: Promise<LearningAutomationResult> | null = null;
let activeChild: ReturnType<typeof spawn> | null = null;

export function startLearningAutomationScheduler(
  logger: Pick<Console, 'info' | 'error'> = console
): LearningAutomationController {
  if (config.NODE_ENV === 'test' || !config.LEARNING_AUTOMATION_ENABLED) {
    return {
      enabled: false,
      runNow: () => Promise.resolve({ status: 'skipped', runId: null, reason: 'automation_disabled' }),
      stop: () => Promise.resolve()
    };
  }

  let stopped = false;
  let startTimer: NodeJS.Timeout | null = null;
  const intervalMs = config.LEARNING_AUTOMATION_INTERVAL_MINUTES * 60_000;
  const intervalTimer = setInterval(() => {
    if (stopped) return;
    void runLearningAutomationOnce('interval', logger);
  }, intervalMs);
  intervalTimer.unref();

  if (config.LEARNING_AUTOMATION_RUN_ON_START) {
    startTimer = setTimeout(() => {
      if (stopped) return;
      void runLearningAutomationOnce('startup', logger);
    }, config.LEARNING_AUTOMATION_START_DELAY_MS);
    startTimer.unref();
  }

  return {
    enabled: true,
    runNow: () => runLearningAutomationOnce('manual', logger),
    async stop() {
      stopped = true;
      clearInterval(intervalTimer);
      if (startTimer) clearTimeout(startTimer);
      activeChild?.kill();
      if (inFlight) {
        await Promise.race([
          inFlight.catch(() => undefined),
          new Promise((resolve) => {
            const timer = setTimeout(resolve, 5000);
            timer.unref();
          })
        ]);
      }
    }
  };
}

export function runLearningAutomationOnce(
  trigger: AutomationTrigger,
  logger: Pick<Console, 'info' | 'error'> = console
) {
  if (inFlight) {
    return Promise.resolve<LearningAutomationResult>({
      status: 'skipped',
      runId: null,
      reason: 'run_already_in_progress'
    });
  }
  inFlight = executeLearningAutomation(trigger, logger).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function executeLearningAutomation(
  trigger: AutomationTrigger,
  logger: Pick<Console, 'info' | 'error'>
): Promise<LearningAutomationResult> {
  const evidence = await findLatestAcceptedQaSummary();
  if (!evidence) {
    return { status: 'skipped', runId: null, reason: 'no_accepted_qa_summary' };
  }
  const artifactDir = resolveProjectPath(
    `output/learning-engine/runs/auto-${new Date().toISOString().replace(/[:.]/g, '-')}`
  );
  const run = await query<{ id: string }>(
    `INSERT INTO learning_automation_runs(
       trigger_type, status, qa_summary_path, artifact_dir
     )
     VALUES($1, 'running', $2, $3)
     RETURNING id`,
    [trigger, evidence.path, artifactDir]
  );
  const runId = run.rows[0]?.id;
  if (!runId) throw new Error('Learning automation did not return a run id.');

  logger.info(`Learning automation ${runId} started from ${path.basename(evidence.path)}.`);
  try {
    const childResult = await runLearningChild(evidence.path, artifactDir);
    if (childResult.exitCode !== 0) {
      throw new Error(`Learning child exited ${childResult.exitCode}: ${childResult.stderr || childResult.stdout}`);
    }
    const modelId = await getActiveShadowLearningModelId();
    await query(
      `UPDATE learning_automation_runs
       SET status = 'completed', model_id = $1, completed_at = datetime('now')
       WHERE id = $2`,
      [modelId, runId]
    );
    logger.info(`Learning automation ${runId} completed; shadow model ${modelId ?? 'none'}.`);
    return { status: 'completed', runId, artifactDir, modelId };
  } catch (error) {
    const message = safeError(error);
    await query(
      `UPDATE learning_automation_runs
       SET status = 'failed', error_message = $1, completed_at = datetime('now')
       WHERE id = $2`,
      [message, runId]
    ).catch(() => undefined);
    logger.error(`Learning automation ${runId} failed: ${message}`);
    return { status: 'failed', runId, artifactDir, reason: message };
  }
}

async function findLatestAcceptedQaSummary() {
  const root = resolveProjectPath('output/self-stress');
  let files: string[];
  try {
    files = (await fs.readdir(root)).filter((file) => file.endsWith('-summary.json'));
  } catch {
    return null;
  }
  const candidates: Array<{ path: string; summary: AcceptedQaSummary; generatedAt: number }> = [];
  for (const file of files) {
    const filePath = path.join(root, file);
    try {
      const raw = JSON.parse(await fs.readFile(filePath, 'utf8')) as AcceptedQaSummary & { generated_at?: string };
      validateAcceptedQaSummary(raw, { minimumTotal: 100_000 });
      candidates.push({
        path: filePath,
        summary: raw,
        generatedAt: Date.parse(raw.generated_at ?? '') || (await fs.stat(filePath)).mtimeMs
      });
    } catch {
      // An incomplete or rejected QA summary is never learning evidence.
    }
  }
  return candidates.sort((left, right) => right.generatedAt - left.generatedAt)[0] ?? null;
}

async function runLearningChild(summaryPath: string, artifactDir: string) {
  const invocation = learningRunnerInvocation();
  const args = [
    ...invocation.prefixArgs,
    `--summary=${summaryPath}`,
    `--out-dir=${artifactDir}`,
    `--max-per-label=${config.LEARNING_QA_MAX_PER_ROUTE}`,
    '--min-per-label=10',
    '--max-observations=1000',
    '--cluster-min-size=4',
    '--activate-shadow'
  ];
  return new Promise<{ exitCode: number | null; stdout: string; stderr: string }>((resolve, reject) => {
    const child = spawn(invocation.command, args, {
      cwd: resolveProjectPath('.'),
      windowsHide: true,
      env: {
        ...process.env,
        SUNAAR_QA_OFFLINE: '1',
        HF_HUB_OFFLINE: '1',
        TRANSFORMERS_OFFLINE: '1'
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    activeChild = child;
    let stdout = '';
    let stderr = '';
    const append = (current: string, chunk: Buffer) => `${current}${chunk.toString('utf8')}`.slice(-32_000);
    child.stdout.on('data', (chunk: Buffer) => {
      stdout = append(stdout, chunk);
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = append(stderr, chunk);
    });
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`Learning child timed out after ${config.LEARNING_AUTOMATION_TIMEOUT_MS}ms.`));
    }, config.LEARNING_AUTOMATION_TIMEOUT_MS);
    timer.unref();
    child.once('error', (error) => {
      clearTimeout(timer);
      if (activeChild === child) activeChild = null;
      reject(error);
    });
    child.once('close', (exitCode) => {
      clearTimeout(timer);
      if (activeChild === child) activeChild = null;
      resolve({ exitCode, stdout: stdout.trim(), stderr: stderr.trim() });
    });
  });
}

function learningRunnerInvocation() {
  if (config.NODE_ENV === 'production') {
    return {
      command: process.execPath,
      prefixArgs: [resolveProjectPath('apps/api/dist/scripts/runLearningEngine.js')]
    };
  }
  return {
    command: process.execPath,
    prefixArgs: [
      resolveProjectPath('node_modules/tsx/dist/cli.mjs'),
      resolveProjectPath('apps/api/src/scripts/runLearningEngine.ts')
    ]
  };
}

function safeError(error: unknown) {
  return (error instanceof Error ? error.message : String(error)).replace(/[\r\n]+/g, ' ').slice(0, 1000);
}
