import { ensureCustomerKbIndex } from './services/customerKbService.js';
import { reconcilePendingDocumentVectorSyncs } from './services/documentVectorSyncService.js';
import { reconcileInterruptedIngestions } from './services/ingestionService.js';
import { runMigrations } from './services/migrationService.js';

const appliedMigrations = await runMigrations();
console.log(
  appliedMigrations.length
    ? `Applied ${appliedMigrations.length} database migration(s).`
    : 'Database migrations are current.'
);

const vectorSyncRecovery = await reconcilePendingDocumentVectorSyncs();
console.log(
  vectorSyncRecovery.found === 0
    ? 'No pending document vector sync requires startup recovery.'
    : `Document vector sync recovery: found=${vectorSyncRecovery.found}, reconciled=${vectorSyncRecovery.reconciled}, failed=${vectorSyncRecovery.failed}.`
);
if (vectorSyncRecovery.failures.length) {
  console.warn(`Document vector sync recovery failures: ${JSON.stringify(vectorSyncRecovery.failures)}`);
}

const ingestionRecovery = await reconcileInterruptedIngestions();
console.log(
  ingestionRecovery.found === 0
    ? 'No interrupted ingestion jobs require startup recovery.'
    : `Ingestion recovery: found=${ingestionRecovery.found}, resumed=${ingestionRecovery.resumed}, completed=${ingestionRecovery.completed}, failed=${ingestionRecovery.failed}, skipped=${ingestionRecovery.skipped}.`
);
if (ingestionRecovery.failures.length) {
  console.warn(`Ingestion recovery failures: ${JSON.stringify(ingestionRecovery.failures)}`);
}

const customerKb = await ensureCustomerKbIndex();
console.log(
  customerKb.rebuilt
    ? `Built customer KB index with ${customerKb.health.active_records} vectors.`
    : `Customer KB index is current with ${customerKb.health.active_records} vectors.`
);

await import('./server.js');
