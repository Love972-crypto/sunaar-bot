import fs from 'node:fs/promises';
import { createApp } from './app.js';
import { config } from './config.js';
import { closeDb } from './db.js';
import { startLearningAutomationScheduler } from './services/learningAutomationService.js';
import { stopLearningShadowQueue } from './services/learningShadowService.js';
import { configureHttpServer, installGracefulShutdown } from './services/serverRuntimeService.js';
import { resolveProjectPath } from './utils/paths.js';

await fs.mkdir(resolveProjectPath(config.UPLOAD_DIR), { recursive: true });

const app = createApp();
const learningAutomation = startLearningAutomationScheduler();
const server = app.listen(config.PORT, () => {
  console.log(`Sunaar Bot API listening on http://localhost:${config.PORT}`);
});
configureHttpServer(server, {
  requestTimeoutMs: config.HTTP_REQUEST_TIMEOUT_MS,
  headersTimeoutMs: config.HTTP_HEADERS_TIMEOUT_MS,
  keepAliveTimeoutMs: config.HTTP_KEEP_ALIVE_TIMEOUT_MS
});
installGracefulShutdown({
  server,
  closeBackgroundJobs: async () => {
    await learningAutomation.stop();
    await stopLearningShadowQueue(Math.min(5000, config.SHUTDOWN_GRACE_MS));
  },
  closeDatabase: closeDb,
  graceMs: config.SHUTDOWN_GRACE_MS
});
