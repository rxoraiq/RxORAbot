#!/usr/bin/env node
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createIqProductVerificationReviewPacket } from '../tgcloud/lib/medical-knowledge/iq-product-verification-review.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [stagingArg, decisionsArg, outputArg] = process.argv.slice(2);

if (!stagingArg || !decisionsArg || !outputArg) {
  console.error('Usage: node scripts/build-iq-product-verification-review.js <staging-packet.json> <decisions.json> <output.json>');
  process.exit(2);
}

function isInsideProject(filePath) {
  const relative = path.relative(projectRoot, filePath);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

async function readJson(filePath, label) {
  const raw = await readFile(filePath, 'utf8');
  if (Buffer.byteLength(raw, 'utf8') > 5 * 1024 * 1024) throw new Error(`${label} exceeds the 5 MB input limit.`);
  return JSON.parse(raw);
}

try {
  const stagingPath = path.resolve(stagingArg);
  const decisionsPath = path.resolve(decisionsArg);
  const outputPath = path.resolve(outputArg);
  if (stagingPath === decisionsPath || stagingPath === outputPath || decisionsPath === outputPath) {
    throw new Error('Input and output paths must be different.');
  }
  if (isInsideProject(outputPath)) {
    throw new Error('Output must be outside the Git repository to avoid committing local review records.');
  }

  const [stagingPacket, decisionsInput] = await Promise.all([
    readJson(stagingPath, 'Staging packet'),
    readJson(decisionsPath, 'Review decisions')
  ]);
  const decisions = Array.isArray(decisionsInput) ? decisionsInput : decisionsInput?.decisions;
  if (!Array.isArray(decisions)) throw new Error('Review decisions file must be an array or an object containing a decisions array.');

  const packet = createIqProductVerificationReviewPacket({ stagingPacket, decisions });
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(packet, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });

  console.log('IQ PRODUCT VERIFICATION REVIEW: PASS');
  console.log(`Batch: ${packet.batchId}`);
  console.log(`Staged candidates: ${packet.summary.stagedCandidates}`);
  console.log(`Reviewed: ${packet.summary.reviewedCandidates}`);
  console.log(`Pending: ${packet.summary.pendingCandidates}`);
  console.log(`Follow-up required: ${packet.summary.followUpRequired}`);
  console.log(`Rejected observations: ${packet.summary.observationRejected}`);
  console.log(`Output: ${outputPath}`);
  console.log('Catalogue import / public display / clinical activation: disabled');
} catch (error) {
  console.error(`IQ PRODUCT VERIFICATION REVIEW: FAIL — ${error.message}`);
  process.exit(1);
}
