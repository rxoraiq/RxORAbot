import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { buildRxNormCpcStreamingBatch } from '../tgcloud/lib/medical-knowledge/rxnorm-cpc-stream.js';
import { previewRxNormStreamingBatch } from '../tgcloud/lib/medical-knowledge/streaming-import-preview.js';

const rrf = (fields) => `${fields.join('|')}|\n`;

function conso({ rxcui, aui, name }) {
  const f = Array(18).fill('');
  f[0] = rxcui; f[1] = 'ENG'; f[2] = 'P'; f[6] = 'Y'; f[7] = aui;
  f[11] = 'RXNORM'; f[12] = 'IN'; f[13] = rxcui; f[14] = name; f[16] = 'N';
  return rrf(f);
}

function relation() {
  const f = Array(16).fill('');
  f[1] = '710074'; f[2] = 'AUI'; f[3] = 'SY'; f[5] = '12365485'; f[6] = 'AUI';
  f[10] = 'RXNORM'; f[15] = '4096';
  return rrf(f);
}

function sat({ rxcui, name, value }) {
  const f = Array(13).fill('');
  f[0] = rxcui; f[3] = '710074'; f[4] = 'AUI'; f[8] = name; f[9] = 'RXNORM'; f[10] = value; f[11] = 'N'; f[12] = '4096';
  return rrf(f);
}

async function fixture() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'rxora-rxnorm-stream-'));
  const input = path.join(root, 'rrf');
  const output = path.join(root, 'batch');
  await mkdir(input);
  await writeFile(path.join(input, 'RXNCONSO.RRF'), conso({ rxcui: '100', aui: '710074', name: 'Example ingredient' }) + conso({ rxcui: '200', aui: '12365485', name: 'Example synonym' }));
  await writeFile(path.join(input, 'RXNREL.RRF'), relation());
  await writeFile(path.join(input, 'RXNSAT.RRF'), sat({ rxcui: '100', name: 'RXN_AVAILABLE_STRENGTH', value: '10 mg' }));
  return { root, input, output };
}

test('streaming RxNorm builder resolves CPC AUI endpoints without loading RRF files into arrays', async () => {
  const f = await fixture();
  try {
    const { manifest } = await buildRxNormCpcStreamingBatch({ inputDirectory: f.input, sourceVersion: 'test-2026-12-07', outputDirectory: f.output });
    assert.equal(manifest.recordsCount, 2);
    assert.equal(manifest.relationshipEdgesCount, 1);
    assert.equal(manifest.parserCounts.relationshipDiagnostics.auiIndex.mappedAuis, 2);
    assert.equal(manifest.approvedForCommit, false);
    assert.equal(manifest.writesPerformed, false);
  } finally { await rm(f.root, { recursive: true, force: true }); }
});

test('streaming preview verifies files and remains non-writing', async () => {
  const f = await fixture();
  try {
    await buildRxNormCpcStreamingBatch({ inputDirectory: f.input, sourceVersion: 'test-2026-12-07', outputDirectory: f.output });
    const result = await previewRxNormStreamingBatch(f.output);
    assert.equal(result.status, 'ready-for-review');
    assert.equal(result.received, 2);
    assert.equal(result.acceptedForStaging, 2);
    assert.equal(result.relationshipEdges, 1);
    assert.equal(result.approvedForCommit, false);
    assert.equal(result.writesPerformed, false);
  } finally { await rm(f.root, { recursive: true, force: true }); }
});

test('streaming builder refuses to overwrite an existing batch directory', async () => {
  const f = await fixture();
  try {
    await buildRxNormCpcStreamingBatch({ inputDirectory: f.input, sourceVersion: 'test-2026-12-07', outputDirectory: f.output });
    await assert.rejects(() => buildRxNormCpcStreamingBatch({ inputDirectory: f.input, sourceVersion: 'test-2026-12-07', outputDirectory: f.output }));
  } finally { await rm(f.root, { recursive: true, force: true }); }
});

test('streaming preview blocks a manifest whose relationship file was altered', async () => {
  const f = await fixture();
  try {
    await buildRxNormCpcStreamingBatch({ inputDirectory: f.input, sourceVersion: 'test-2026-12-07', outputDirectory: f.output });
    await writeFile(path.join(f.output, 'relationship-edges.ndjson'), '{"bad":true}\n');
    const result = await previewRxNormStreamingBatch(f.output);
    assert.equal(result.status, 'needs-correction');
    assert.equal(result.approvedForCommit, false);
    assert.ok(result.errors.some((item) => item.includes('integrity failed')));
  } finally { await rm(f.root, { recursive: true, force: true }); }
});
