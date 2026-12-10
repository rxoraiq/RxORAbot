import { getCentralSourceReleaseSummary } from '../lib/medical-knowledge/central-source-sync.js';

/**
 * Compatibility task name retained for existing operator workflows.
 * Phase 3.11.1 validates the locally bundled, pinned release only.
 * It performs no network request and writes nothing to KV or the database.
 */
export default async function () {
  const result = getCentralSourceReleaseSummary();
  console.log('RXORA_CENTRAL_SOURCE_RELEASE', JSON.stringify(result));
  return result;
}
