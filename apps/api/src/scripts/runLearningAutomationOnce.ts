import { closeDb } from '../db.js';
import { runLearningAutomationOnce } from '../services/learningAutomationService.js';

let exitCode = 0;
try {
  const result = await runLearningAutomationOnce('manual');
  console.log(JSON.stringify(result, null, 2));
  if (result.status !== 'completed') exitCode = 1;
} catch (error) {
  exitCode = 1;
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
} finally {
  await closeDb().catch(() => undefined);
}

process.exitCode = exitCode;
