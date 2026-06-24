import { buildCustomerKbIndex, loadCustomerKbEntries } from '../services/customerKbService.js';

const entries = await loadCustomerKbEntries();
console.log(`Validated ${entries.length} customer KB entries.`);
const index = await buildCustomerKbIndex();
console.log(`Built Sunaar customer KB index with ${index.records.length} question vectors.`);
