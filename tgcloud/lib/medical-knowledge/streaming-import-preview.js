import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createInterface } from 'node:readline';
import { getSourceById, isSourceEligibleForCommercialIngestion } from './source-registry.js';
import { validateSourceReference } from './contracts.js';

const text = (value) => typeof value === 'string' && value.trim().length > 0;
const date = (value) => text(value) && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

async function* readJsonLines(filePath) {
  const input = createReadStream(filePath, { encoding: 'utf8' });
  const rl = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of rl) if (line.trim()) yield line;
  } finally {
    rl.close();
    input.destroy();
  }
}

async function verifyFile(filePath, expectedHash, expectedBytes) {
  const info = await stat(filePath);
  if (Number.isFinite(expectedBytes) && info.size !== expectedBytes) return { valid: false, reason: 'byte_length_mismatch' };
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(filePath)) hash.update(chunk);
  if (hash.digest('hex') !== expectedHash) return { valid: false, reason: 'sha256_mismatch' };
  return { valid: true };
}

export async function previewRxNormStreamingBatch(outputDirectory) {
  const manifestPath = path.join(outputDirectory, 'manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const errors = [];
  if (manifest.format !== 'rxnorm-cpc-streaming-batch-v1') errors.push('unsupported streaming batch format');
  if (!text(manifest.batchId) || !text(manifest.sourceId) || !text(manifest.sourceVersion)) errors.push('batch identity fields are incomplete');
  if (!/^[a-f0-9]{64}$/i.test(manifest.sourceArtifactSha256 || '')) errors.push('sourceArtifactSha256 is invalid');
  if (!date(manifest.retrievedAt)) errors.push('retrievedAt is invalid');
  if (manifest.stream !== 'identity-reference' || manifest.jurisdiction !== 'US') errors.push('RxNorm batch must remain a US identity-reference stream');
  if (manifest.approvedForCommit !== false || manifest.writesPerformed !== false) errors.push('streaming batch must never claim approval or writes');

  const source = getSourceById(manifest.sourceId);
  if (!source) errors.push('sourceId is not registered');
  else {
    if (!isSourceEligibleForCommercialIngestion(source)) errors.push('source is not eligible for identity-reference ingestion');
    if (!source.jurisdiction?.includes('US')) errors.push('source jurisdiction does not cover US identity references');
  }
  const evidence = validateSourceReference({
    sourceId: manifest.sourceId,
    sourceVersion: manifest.sourceVersion,
    locator: manifest.sourceLocator,
    retrievedAt: manifest.retrievedAt
  });
  if (!evidence.valid) errors.push(...evidence.errors);

  const recordsPath = path.join(outputDirectory, 'identity-records.ndjson');
  const edgesPath = path.join(outputDirectory, 'relationship-edges.ndjson');
  const recordsIntegrity = await verifyFile(recordsPath, manifest.recordsSha256, manifest.recordsBytes).catch(() => ({ valid: false, reason: 'records_file_missing' }));
  const edgesIntegrity = await verifyFile(edgesPath, manifest.relationshipEdgesSha256, manifest.relationshipEdgesBytes).catch(() => ({ valid: false, reason: 'relationship_edges_file_missing' }));
  if (!recordsIntegrity.valid) errors.push(`identity records integrity failed: ${recordsIntegrity.reason}`);
  if (!edgesIntegrity.valid) errors.push(`relationship edge integrity failed: ${edgesIntegrity.reason}`);

  const seen = new Set();
  const acceptedSamples = [];
  const rejectedSamples = [];
  let received = 0;
  let accepted = 0;
  let rejected = 0;
  let duplicateCount = 0;
  if (recordsIntegrity.valid) {
    for await (const line of readJsonLines(recordsPath)) {
      received += 1;
      let record;
      try { record = JSON.parse(line); } catch {
        rejected += 1;
        if (rejectedSamples.length < 5) rejectedSamples.push({ index: received - 1, reason: 'invalid_json_record' });
        continue;
      }
      const recordErrors = [];
      if (!text(record.externalId)) recordErrors.push('externalId is required');
      if (!text(record.displayName)) recordErrors.push('displayName is required');
      if (!text(record.locator)) recordErrors.push('record locator is required');
      if (record.jurisdiction !== 'US') recordErrors.push('record jurisdiction must remain US');
      if (record.facts?.length || record.clinicalFacts?.length || record.dosing || record.interactions) recordErrors.push('identity stream cannot contain clinical facts');
      if (record.labelSections || record.fullLabelText || record.monographText) recordErrors.push('identity stream cannot contain full label text');
      if (record.externalId) {
        if (seen.has(record.externalId)) {
          duplicateCount += 1;
          recordErrors.push('duplicate externalId');
        }
        seen.add(record.externalId);
      }
      if (recordErrors.length) {
        rejected += 1;
        if (rejectedSamples.length < 5) rejectedSamples.push({ index: received - 1, externalId: record.externalId ?? null, errors: recordErrors });
      } else {
        accepted += 1;
        if (acceptedSamples.length < 5) acceptedSamples.push({ externalId: record.externalId, displayName: record.displayName, termTypes: record.termTypes ?? [], relationshipCount: record.relationshipCount ?? 0, jurisdiction: record.jurisdiction, clinicalStatus: 'unavailable', candidateOnly: true });
      }
    }
  }

  let edgeCount = 0;
  let malformedEdges = 0;
  if (edgesIntegrity.valid) {
    for await (const line of readJsonLines(edgesPath)) {
      edgeCount += 1;
      try {
        const edge = JSON.parse(line);
        if (!text(edge.relationship) || !text(edge.sourceVocabulary) || (!edge.rxCui1 && !edge.rxCui2)) malformedEdges += 1;
      } catch { malformedEdges += 1; }
    }
  }

  if (received !== manifest.recordsCount) errors.push('recordsCount does not match the NDJSON file');
  if (edgeCount !== manifest.relationshipEdgesCount) errors.push('relationshipEdgesCount does not match the NDJSON file');
  if (malformedEdges > 0) errors.push(`${malformedEdges} malformed relationship edges found`);
  if (received === 0) errors.push('identity record stream is empty');
  if (edgeCount === 0) errors.push('no relationship edges retained; batch cannot be staged');
  if (Number(manifest.parserCounts?.retainedRelationshipEdges ?? -1) !== edgeCount) errors.push('parser relationship count does not match edge file');
  if (rejected > 0) errors.push('one or more identity records failed validation');

  return {
    batchId: manifest.batchId,
    status: errors.length ? 'needs-correction' : 'ready-for-review',
    received,
    acceptedForStaging: accepted,
    rejected,
    duplicateCount,
    relationshipEdges: edgeCount,
    malformedRelationshipEdges: malformedEdges,
    approvedForCommit: false,
    writesPerformed: false,
    requiresHumanReview: true,
    errors,
    acceptedSamples,
    rejectedSamples,
    manifest
  };
}

export function formatStreamingPreview(result) {
  return [
    `Batch: ${result.batchId ?? 'unknown'}`,
    `Status: ${result.status}`,
    `Received: ${result.received}`,
    `Ready for staging review: ${result.acceptedForStaging}`,
    `Rejected: ${result.rejected}`,
    `Relationship edges verified: ${result.relationshipEdges}`,
    `Malformed relationship edges: ${result.malformedRelationshipEdges}`,
    `Approved for commit: no`,
    `Writes performed: no`,
    ...result.errors.map((error) => `Error: ${error}`)
  ].join('\n');
}
