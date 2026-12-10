#!/usr/bin/env node
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createIqProductVerificationStagingBatch } from '../tgcloud/lib/medical-knowledge/iq-product-verification-staging.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [inputArg, outputArg] = process.argv.slice(2);

if (!inputArg || !outputArg) {
  console.error('Usage: node scripts/build-iq-product-verification-staging.js <input.json> <output.json>');
  process.exit(2);
}

function isInsideProject(filePath) {
  const relative = path.relative(projectRoot, filePath);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

try {
  const inputPath = path.resolve(inputArg);
  const outputPath = path.resolve(outputArg);
  if (isInsideProject(outputPath)) {
    throw new Error('Output must be outside the Git repository to avoid committing generated verification records.');
  }
  if (inputPath === outputPath) throw new Error('Input and output paths must be different.');

  const raw = await readFile(inputPath, 'utf8');
  const parsed = JSON.parse(raw);
  const packet = createIqProductVerificationStagingBatch(parsed);
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(packet, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });

  console.log('IQ PRODUCT VERIFICATION STAGING: PASS');
  console.log(`Batch: ${packet.batchId}`);
  console.log(`Received: ${packet.summary.received}`);
  console.log(`Staged for review: ${packet.summary.stagedForReview}`);
  console.log(`Rejected: ${packet.summary.rejected}`);
  console.log(`Conflicting candidate IDs: ${packet.summary.conflictingCandidateIds}`);
  console.log(`Output: ${outputPath}`);
  console.log('Catalog writes: none');
  console.log('Clinical activation: disabled');
} catch (error) {
  console.error(`IQ PRODUCT VERIFICATION STAGING: FAIL — ${error.message}`);
  process.exit(1);
}
