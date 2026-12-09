#!/usr/bin/env node
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildRxNormCpcStreamingBatch } from '../tgcloud/lib/medical-knowledge/rxnorm-cpc-stream.js';

export { buildRxNormCpcStreamingBatch };

async function main() {
  const [inputDirectory, sourceVersion, outputDirectory, archivePath] = process.argv.slice(2);
  if (!inputDirectory || !sourceVersion || !outputDirectory) {
    process.stderr.write('Usage: node scripts/medical-knowledge-build-rxnorm-batch-stream.js <extracted-cpc-directory> <release-version> <output-directory> [source-archive.zip]\n');
    process.exitCode = 2;
    return;
  }
  try {
    const result = await buildRxNormCpcStreamingBatch({ inputDirectory, sourceVersion, outputDirectory, archivePath: archivePath || null });
    const c = result.manifest.parserCounts;
    process.stdout.write(`Prepared ${c.concepts} RxNorm identity candidates.\n`);
    process.stdout.write(`Relationship edges retained: ${c.retainedRelationshipEdges}; skipped: ${c.skippedRelationshipRows} of ${c.totalRelationshipRows}.\n`);
    process.stdout.write(`Relationship diagnostics: ${JSON.stringify(c.relationshipDiagnostics)}\n`);
    process.stdout.write(`US NDC / UNII identifiers retained: ${c.retainedUsIdentifiers}; identity UI attributes retained: ${c.retainedIdentityAttributes}; other attributes skipped: ${c.skippedAttributes}.\n`);
    process.stdout.write(`Source SHA-256: ${result.manifest.sourceArtifactSha256}\n`);
    process.stdout.write(`Streaming batch directory: ${result.outputDirectory}\n`);
    process.stdout.write('US-only terminology reference. No clinical facts, dose rules, Iraqi registration, prices, or database writes were created.\n');
  } catch (error) {
    process.stderr.write(`Streaming batch preparation failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}

if (import.meta.url === pathToFileURL(path.resolve(process.argv[1] || '')).href) await main();
