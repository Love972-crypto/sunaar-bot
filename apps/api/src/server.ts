import fs from 'node:fs/promises';
import { createApp } from './app.js';
import { config } from './config.js';
import { resolveProjectPath } from './utils/paths.js';

await fs.mkdir(resolveProjectPath(config.UPLOAD_DIR), { recursive: true });

const app = createApp();
app.listen(config.PORT, () => {
  console.log(`Sunaar Bot API listening on http://localhost:${config.PORT}`);
});
