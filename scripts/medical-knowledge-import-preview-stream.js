#!/usr/bin/env node
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { formatStreamingPreview, previewRxNormStreamingBatch } from '../tgcloud/lib/medical-knowledge/streaming-import-preview.js';

export { previewRxNormStreamingBatch, formatStreamingPreview };

async function main() {
  const directory = process.argv[2];
  if (!directory) {
    process.stderr.write('Usage: node scripts/medical-knowledge-import-preview-stream.js <streaming-batch-directory>\n');
    process.exitCode = 2;
    return;
  }
  try {
    const preview = await previewRxNormStreamingBatch(directory);
    process.stdout.write(`${formatStreamingPreview(preview)}\n\n`);
    process.stdout.write(`Sample accepted identity candidates (maximum 5):\n${JSON.stringify(preview.acceptedSamples, null, 2)}\n`);
    if (preview.rejectedSamples.length) process.stdout.write(`Sample rejected records (maximum 5):\n${JSON.stringify(preview.rejectedSamples, null, 2)}\n`);
    process.stdout.write('Streaming preview performs no writes. Full records and source relationships remain in the batch directory.\n');
    if (preview.status !== 'ready-for-review') process.exitCode = 1;
  } catch (error) {
    process.stderr.write(`Streaming import preview failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}

if (import.meta.url === pathToFileURL(path.resolve(process.argv[1] || '')).href) await main();
