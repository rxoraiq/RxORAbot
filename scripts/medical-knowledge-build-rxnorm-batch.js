#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseRxNormReleaseFiles } from '../tgcloud/lib/medical-knowledge/adapters/rxnorm-cpc.js';

const [inputDirectory, sourceVersion, outputPath, archivePath] = process.argv.slice(2);
if (!inputDirectory || !sourceVersion || !outputPath) {
  process.stderr.write('Usage: node scripts/medical-knowledge-build-rxnorm-batch.js <extracted-cpc-directory> <release-version> <output.json> [source-archive.zip]\n');
  process.exitCode = 2;
} else {
  try {
    const consoPath = path.join(inputDirectory, 'RXNCONSO.RRF');
    const relPath = path.join(inputDirectory, 'RXNREL.RRF');
    const satPath = path.join(inputDirectory, 'RXNSAT.RRF');
    const [consoBytes, relBytes, satBytes] = await Promise.all([
      readFile(consoPath), readFile(relPath), readFile(satPath)
    ]);
    const archiveBytes = archivePath ? await readFile(archivePath) : null;
    const hash = createHash('sha256');
    if (archiveBytes) hash.update(archiveBytes);
    else {
      hash.update('RXNCONSO.RRF\0').update(consoBytes);
      hash.update('RXNREL.RRF\0').update(relBytes);
      hash.update('RXNSAT.RRF\0').update(satBytes);
    }
    const parsed = parseRxNormReleaseFiles({
      consoLines: consoBytes.toString('utf8').split(/\r?\n/).filter(Boolean),
      relLines: relBytes.toString('utf8').split(/\r?\n/).filter(Boolean),
      satLines: satBytes.toString('utf8').split(/\r?\n/).filter(Boolean)
    });
    const retrievedAt = new Date().toISOString().slice(0, 10);
    const batch = {
      batchId: `rxnorm-cpc-${sourceVersion}`,
      sourceId: 'NLM-RXNORM-CURRENT-PRESCRIBABLE',
      sourceVersion,
      sourceLocator: 'RXNCONSO.RRF + RXNREL.RRF + RXNSAT.RRF',
      sourceArtifactSha256: hash.digest('hex'),
      retrievedAt,
      stream: 'identity-reference',
      jurisdiction: 'US',
      parserVersion: '3.1.0',
      parserCounts: {
        concepts: parsed.parsedConcepts,
        skippedConsoRows: parsed.skippedRows,
        totalRelationshipRows: parsed.relationshipDiagnostics.totalRows,
        retainedRelationshipEdges: parsed.relationshipRows,
        skippedRelationshipRows: parsed.skippedRelationshipRows,
        relationshipDiagnostics: parsed.relationshipDiagnostics,
        retainedUsIdentifiers: parsed.identifierRows,
        retainedIdentityAttributes: parsed.identityAttributeRows,
        skippedAttributes: parsed.skippedAttributeRows,
        attributeDiagnostics: parsed.attributeDiagnostics
      },
      records: parsed.records
    };
    await writeFile(outputPath, `${JSON.stringify(batch)}\n`, { flag: 'wx' });
    process.stdout.write(`Prepared ${parsed.parsedConcepts} RxNorm identity candidates.\n`);
    process.stdout.write(`Relationship edges retained: ${parsed.relationshipRows}; skipped: ${parsed.skippedRelationshipRows} of ${parsed.relationshipDiagnostics.totalRows}.\n`);
    process.stdout.write(`Relationship skip reasons: ${JSON.stringify(parsed.relationshipDiagnostics)}\n`);
    process.stdout.write(`US NDC / UNII identifiers retained: ${parsed.identifierRows}; identity UI attributes retained: ${parsed.identityAttributeRows}; other attributes skipped: ${parsed.skippedAttributeRows}.\n`);
    process.stdout.write(`Attribute skip reasons: ${JSON.stringify(parsed.attributeDiagnostics)}\n`);
    process.stdout.write(`Source SHA-256: ${batch.sourceArtifactSha256}\n`);
    process.stdout.write(`Batch written to: ${outputPath}\n`);
    process.stdout.write('US-only terminology reference. No clinical facts, dose rules, Iraqi registration, prices, or database writes were created.\n');
  } catch (error) {
    process.stderr.write(`Batch preparation failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}
