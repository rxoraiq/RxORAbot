#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { previewMedicalKnowledgeImport, summarizeImportPreview } from '../tgcloud/lib/medical-knowledge/import-pipeline.js';

const filePath = process.argv[2];
if (!filePath) {
  process.stderr.write('Usage: node scripts/medical-knowledge-import-preview.js <batch.json>\n');
  process.exitCode = 2;
} else {
  try {
    const raw = await readFile(filePath, 'utf8');
    const batch = JSON.parse(raw);
    const preview = previewMedicalKnowledgeImport(batch);
    process.stdout.write(`${summarizeImportPreview(preview)}\n\n`);
    process.stdout.write(`Sample accepted identity candidates (maximum 5):\n`);
    process.stdout.write(`${JSON.stringify((preview.acceptedRecords ?? []).slice(0, 5), null, 2)}\n`);
    if (preview.rejectedRecords?.length) {
      process.stdout.write(`\nSample rejected records (maximum 5):\n`);
      process.stdout.write(`${JSON.stringify(preview.rejectedRecords.slice(0, 5), null, 2)}\n`);
    }
    process.stdout.write('Full batch remains in the source JSON file; preview performs no writes.\n');
    if (preview.status !== 'ready-for-review') process.exitCode = 1;
  } catch (error) {
    process.stderr.write(`Import preview failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}
