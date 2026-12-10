#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createUploadedSourceCoverageManifest, UPLOADED_SOURCE_PROFILES } from '../tgcloud/lib/medical-knowledge/source-coverage.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCES = [
  ['BPAC-NZ-ANTIBIOTIC-GUIDE-2023-UPLOADED', 'Updated Antibiotic Guidelines.pdf'],
  ['INJECTABLE-DRUGS-GUIDE-2011-UPLOADED', 'Injectable drugs guide (1).pdf'],
  ['WHO-AWARE-ANTIBIOTIC-BOOK-WEB-ANNEX-INFOGRAPHICS-2022-UPLOADED', 'The WHO Antibiotics Book 2022.pdf'],
  ['BNF-85-MARCH-SEPTEMBER-2023-UPLOADED', 'ALGrawany BNF-89th March-september  2025.pdf'],
  ['BNF-FOR-CHILDREN-2022-2023-UPLOADED', 'BNF for children 2022-2023 (1).pdf']
];

const args = process.argv.slice(2);
if (args.length !== SOURCES.length + 1) {
  console.error('Usage: node scripts/build-uploaded-source-coverage.js <bpac.pdf> <injectable.pdf> <who-annex.pdf> <bnf85.pdf> <bnfc.pdf> <output.json>');
  process.exit(2);
}

const inputs = args.slice(0, SOURCES.length).map((item) => path.resolve(item));
const outputPath = path.resolve(args[SOURCES.length]);
const relativeOutput = path.relative(ROOT, outputPath);
if (relativeOutput !== '..' && !relativeOutput.startsWith(`..${path.sep}`) && !path.isAbsolute(relativeOutput)) {
  console.error(`Refusing to write derived source metadata inside the Git repository: ${outputPath}`);
  process.exit(1);
}
if (existsSync(outputPath)) {
  console.error(`Refusing to overwrite existing output: ${outputPath}`);
  process.exit(1);
}
for (const file of inputs) {
  if (!existsSync(file)) {
    console.error(`Missing source PDF: ${file}`);
    process.exit(1);
  }
}

const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex');
const manifests = [];
for (let index = 0; index < SOURCES.length; index += 1) {
  const [sourceId] = SOURCES[index];
  const file = inputs[index];
  const profile = UPLOADED_SOURCE_PROFILES[sourceId];
  if (!profile) throw new Error(`Missing coverage profile: ${sourceId}`);

  const actualHash = sha256(readFileSync(file));
  if (actualHash !== profile.expectedSourceSha256) {
    throw new Error(`SHA-256 mismatch for ${profile.fileName}; expected central manifest fingerprint ${profile.expectedSourceSha256}, got ${actualHash}`);
  }

  const pdfInfo = execFileSync('pdfinfo', [file], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  const match = pdfInfo.match(/^Pages:\s+(\d+)$/m);
  if (!match) throw new Error(`Could not read page count for ${file}`);
  const actualPageCount = Number(match[1]);
  if (actualPageCount !== profile.expectedPages) {
    throw new Error(`Page count mismatch for ${profile.fileName}: expected ${profile.expectedPages}, got ${actualPageCount}`);
  }

  const extracted = execFileSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const pages = extracted.split('\f').slice(0, actualPageCount);
  if (pages.length !== actualPageCount) {
    throw new Error(`Page extraction mismatch for ${profile.fileName}: expected ${actualPageCount}, got ${pages.length}`);
  }

  const manifest = createUploadedSourceCoverageManifest({
    sourceId,
    sourceFileSha256: actualHash,
    pages,
    actualPageCount
  });
  manifests.push(manifest);
  console.log(`${profile.fileName}: ${manifest.indexedPageCount}/${manifest.expectedPageCount} pages indexed; ${manifest.totalWordsIndexed} words scanned; complete=${manifest.pageCoverageComplete}; SHA-256=PASS`);
}

const output = {
  schemaVersion: '1.1.0',
  generatedAt: new Date().toISOString(),
  purpose: 'Page-level source coverage and topic/field discovery only; not a clinical dataset.',
  sourceManifest: 'rxoraiq/RxORA-Medical-Sources phase-3.10.1',
  sourceCount: manifests.length,
  expectedSourceCount: SOURCES.length,
  totalPagesIndexed: manifests.reduce((sum, item) => sum + item.indexedPageCount, 0),
  expectedTotalPages: SOURCES.reduce((sum, [id]) => sum + UPLOADED_SOURCE_PROFILES[id].expectedPages, 0),
  allPageCoverageComplete: manifests.every((item) => item.pageCoverageComplete),
  allClinicalUseDisabled: manifests.every((item) => item.clinicalUseEligible === false),
  allCatalogueImportBlocked: manifests.every((item) => item.catalogueImportAllowed === false),
  sources: manifests
};

if (output.sourceCount !== 5 || output.totalPagesIndexed !== 4352 || !output.allPageCoverageComplete || !output.allClinicalUseDisabled || !output.allCatalogueImportBlocked) {
  throw new Error('Coverage manifest aggregate validation failed');
}
writeFileSync(outputPath, `${JSON.stringify(output, null, 2)}\n`, { flag: 'wx' });
console.log(`Coverage manifest written: ${outputPath}`);
console.log(`TOTAL: ${output.totalPagesIndexed}/${output.expectedTotalPages} pages; sources=${output.sourceCount}; complete=true; clinical activation=blocked; catalogue import=blocked`);
