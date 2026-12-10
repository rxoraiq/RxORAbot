import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const sourceRoot = path.resolve(process.argv[2] || '');
if (!process.argv[2]) throw new Error('Usage: node scripts/build-central-source-release.mjs <central-repository-path>');
const releaseVersion = 'phase-3.10.1';
const releaseRoot = path.join(sourceRoot, 'releases', releaseVersion);
const expectedCommit = '3de458c7941eb76a6a7e3cd2ade9ca40e1ba8d70';
const expectedCatalogSha256 = 'e2a28381a98edaf7569fe9b8c4c56c9d7406aabdffd28c2e2ad4e364e8d2ae7f';
const expected = [
  { sourceId: 'BPAC-NZ-ANTIBIOTIC-GUIDE-2023-UPLOADED', file: 'sources/source-01-bpacnz.json', localFileName: 'Updated Antibiotic Guidelines.pdf', pageCount: 43, sourceFileSha256: 'f6104e33b8e6919b9a4a27f7d95c2a3b3809aa416dfc7a2ac2e174de2746d8a8', rightsStatus: 'copyright-restricted' },
  { sourceId: 'INJECTABLE-DRUGS-GUIDE-2011-UPLOADED', file: 'sources/source-02-injectable.json', localFileName: 'Injectable drugs guide (1).pdf', pageCount: 928, sourceFileSha256: 'a1daa7a556d9f6ae04765266d9392c20f99f72d8d4695338caf4cc54353e47bc', rightsStatus: 'all-rights-reserved-prior-written-permission-required' },
  { sourceId: 'WHO-AWARE-ANTIBIOTIC-BOOK-WEB-ANNEX-INFOGRAPHICS-2022-UPLOADED', file: 'sources/source-03-who-aware-web-annex-2022.json', localFileName: 'The WHO Antibiotics Book 2022.pdf', pageCount: 160, sourceFileSha256: '1859db03f08e20c64903102b37e226d22c3883841a340127309b4ad790891c35', rightsStatus: 'cc-by-nc-sa-3.0-igo' },
  { sourceId: 'BNF-85-MARCH-SEPTEMBER-2023-UPLOADED', file: 'sources/source-04-bnf-85-2023.json', localFileName: 'ALGrawany BNF-89th March-september  2025.pdf', pageCount: 1906, sourceFileSha256: 'f695b3c5ec8bc55ef2c32a70951538f499bcceb7c05db23c3005515069a7a49f', rightsStatus: 'all-rights-reserved-prior-written-permission-required' },
  { sourceId: 'BNF-FOR-CHILDREN-2022-2023-UPLOADED', file: 'sources/source-05-bnfc-2022-2023.json', localFileName: 'BNF for children 2022-2023 (1).pdf', pageCount: 1315, sourceFileSha256: '410c624773921538f272d5203190e3034d3ada11c3afc32cc55e526e92f6593b', rightsStatus: 'all-rights-reserved-prior-written-permission-required' }
];
const manifestPath = 'manifest.json';
const catalogPath = 'snapshots/approved/medications.catalog.json';
const requiredManifestPolicies = [
  'noUploadedPdfBytesInBotRuntime', 'noCopiedCopyrightedMonographs', 'noSyntheticMedicationRecords',
  'noClinicalFactWithoutIraqApplicabilityAndPharmacistReview', 'noCommercialIngestionWithoutReusePermission',
  'missingFromIndexDoesNotMeanUnregisteredOrUnsafe'
];
const fail = (message) => { throw new Error(`Central release build rejected: ${message}`); };
const readText = (relative) => {
  const full = path.resolve(releaseRoot, relative);
  if (!full.startsWith(releaseRoot + path.sep)) fail(`unsafe path: ${relative}`);
  return fs.readFileSync(full, 'utf8');
};
const parse = (relative) => {
  const raw = readText(relative);
  try { return { raw, value: JSON.parse(raw) }; }
  catch { fail(`${relative} is not valid JSON`); }
};
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const assert = (condition, message) => { if (!condition) fail(message); };

assert(fs.existsSync(path.join(sourceRoot, '.git')), 'source repository .git directory is missing');
const head = execFileSync('git', ['-C', sourceRoot, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const remoteHead = execFileSync('git', ['-C', sourceRoot, 'rev-parse', 'origin/main'], { encoding: 'utf8' }).trim();
const dirty = execFileSync('git', ['-C', sourceRoot, 'status', '--porcelain'], { encoding: 'utf8' }).trim();
assert(head === expectedCommit && remoteHead === expectedCommit, `central commit mismatch (HEAD=${head}, origin/main=${remoteHead})`);
assert(!dirty, 'central repository is not clean');

const manifest = parse(manifestPath).value;
const catalogRaw = parse(catalogPath).raw;
const catalog = JSON.parse(catalogRaw);
assert(manifest.releaseVersion === releaseVersion, 'unexpected releaseVersion');
assert(manifest.repositoryRole === 'central-source-of-truth', 'repositoryRole mismatch');
assert(manifest.jurisdiction === 'IQ', 'manifest jurisdiction must be IQ');
assert(manifest.catalog?.path === `releases/${releaseVersion}/${catalogPath}`, 'manifest catalog path mismatch');
assert(manifest.catalog?.catalogVersion === '0.0.0-empty' && manifest.catalog?.status === 'not-populated', 'manifest catalog must be the empty snapshot');
assert(manifest.catalog?.recordCount === 0 && manifest.catalog?.clinicalFactCount === 0, 'manifest counts must both be zero');
assert(manifest.catalog?.sha256 === expectedCatalogSha256, 'manifest catalog SHA-256 differs from the pinned fingerprint');
assert(sha256(catalogRaw) === manifest.catalog.sha256, 'actual catalog file SHA-256 does not match manifest');
assert(Array.isArray(manifest.sourceRecords) && manifest.sourceRecords.length === expected.length, 'manifest must list exactly five source records');
for (const key of requiredManifestPolicies) assert(manifest.policy?.[key] === true, `manifest policy ${key} must be true`);

assert(catalog.catalogVersion === manifest.catalog.catalogVersion, 'catalogVersion mismatch');
assert(catalog.sourceManifestVersion === releaseVersion, 'catalog sourceManifestVersion mismatch');
assert(catalog.jurisdiction === 'IQ' && catalog.status === 'not-populated', 'catalog must be an unpopulated Iraq snapshot');
assert(Array.isArray(catalog.records) && catalog.records.length === 0, 'catalog must contain zero medication records');
assert(catalog.policy && typeof catalog.policy === 'object' && !Array.isArray(catalog.policy), 'catalog policy missing');
for (const [key, value] of Object.entries(catalog.policy)) assert(value === true, `catalog policy ${key} must be true`);
assert(catalog.policy.noSyntheticDrugRecords === true, 'catalog must prohibit synthetic medicine records');
assert(catalog.policy.noClinicalFactWithoutEvidence === true, 'catalog must prohibit clinical facts without evidence');
assert(Object.keys(catalog.policy).some((key) => /clinicalactivation/i.test(key)), 'catalog clinical activation policy is missing');
assert(Object.keys(catalog.policy).some((key) => /commercialingestion/i.test(key)), 'catalog commercial ingestion policy is missing');
assert(Object.keys(catalog.policy).some((key) => /missingfromindexdoesnotmeanunregisteredorunsafe/i.test(key)), 'catalog missing-index safety policy is missing');

const sources = [];
const resourceDigests = {
  manifestSha256: sha256(JSON.stringify(manifest)),
  catalogSha256: sha256(JSON.stringify(catalog)),
  catalogRawSha256: sha256(catalogRaw),
  sourceRecords: []
};
for (let index = 0; index < expected.length; index += 1) {
  const profile = expected[index];
  const expectedPath = `releases/${releaseVersion}/${profile.file}`;
  assert(manifest.sourceRecords[index] === expectedPath, `source record path/order mismatch at index ${index}`);
  const { raw, value: record } = parse(profile.file);
  assert(record.sourceId === profile.sourceId, `${profile.sourceId}: source ID mismatch`);
  assert(record.localFileName === profile.localFileName, `${profile.sourceId}: local file name mismatch`);
  assert(record.pageCount === profile.pageCount, `${profile.sourceId}: page count mismatch`);
  assert(record.sourceFileSha256 === profile.sourceFileSha256, `${profile.sourceId}: source PDF hash mismatch`);
  assert(record.rightsStatus === profile.rightsStatus, `${profile.sourceId}: rights status mismatch`);
  assert(record.contentStorage === 'metadata-only', `${profile.sourceId}: contentStorage must be metadata-only`);
  assert(record.contentExtracted === false, `${profile.sourceId}: contentExtracted must be false`);
  assert(record.clinicalActivation === false, `${profile.sourceId}: clinicalActivation must be false`);
  assert(record.clinicalRecordsImported === false, `${profile.sourceId}: clinicalRecordsImported must be false`);
  resourceDigests.sourceRecords.push({ sourceId: profile.sourceId, path: expectedPath, sha256: sha256(raw) });
  sources.push(record);
}

const release = {
  schemaVersion: 1,
  repository: 'rxoraiq/RxORA-Medical-Sources',
  repositoryCommit: head,
  releaseVersion,
  status: 'metadata-only',
  manifest,
  catalog,
  sources,
  resourceDigests,
  coverage: { sourceCount: sources.length, totalPages: expected.reduce((sum, item) => sum + item.pageCount, 0) },
  clinicalActivation: false,
  clinicalRecordsImported: false,
  catalogueImportAllowed: false
};
const serialized = JSON.stringify(release);
assert(Buffer.byteLength(serialized, 'utf8') <= 60 * 1024, 'metadata bundle exceeds the 60 KB safety ceiling');
const moduleText = `// Generated by scripts/build-central-source-release.mjs. Do not edit by hand.\nconst deepFreeze = (value) => {\n  if (value && typeof value === 'object' && !Object.isFrozen(value)) {\n    Object.freeze(value);\n    for (const child of Object.values(value)) deepFreeze(child);\n  }\n  return value;\n};\nexport const CENTRAL_SOURCE_RELEASE = deepFreeze(JSON.parse(${JSON.stringify(serialized)}));\n`;
const output = path.join(process.cwd(), 'tgcloud/lib/medical-knowledge/central-source-release.js');
fs.writeFileSync(output, moduleText, 'utf8');
console.log(JSON.stringify({
  status: 'built-and-verified', releaseVersion, repositoryCommit: head,
  sourceCount: sources.length, totalPages: release.coverage.totalPages,
  catalogRecords: catalog.records.length, clinicalFacts: manifest.catalog.clinicalFactCount,
  bundleBytes: Buffer.byteLength(serialized, 'utf8'), output: path.relative(process.cwd(), output),
  clinicalActivation: false, catalogueImportAllowed: false
}, null, 2));
