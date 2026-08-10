import { runMigrations } from '../services/migrationService.js';
import { closeDb } from '../db.js';

await runMigrations();
await closeDb();
