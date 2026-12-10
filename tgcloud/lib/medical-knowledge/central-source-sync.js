import { CENTRAL_SOURCE_RELEASE } from './central-source-release.js';

export const CENTRAL_SOURCE_SYNC_VERSION = '1.1.0-local-release';
export const CENTRAL_SOURCE_RELEASE_VERSION = 'phase-3.10.1';
export const CENTRAL_SOURCE_REPOSITORY = 'rxoraiq/RxORA-Medical-Sources';
export const CENTRAL_SOURCE_COMMIT = '3de458c7941eb76a6a7e3cd2ade9ca40e1ba8d70';

export const CENTRAL_SOURCE_PROFILES = Object.freeze([
  Object.freeze({ sourceId: 'BPAC-NZ-ANTIBIOTIC-GUIDE-2023-UPLOADED', pageCount: 43, sourceFileSha256: 'f6104e33b8e6919b9a4a27f7d95c2a3b3809aa416dfc7a2ac2e174de2746d8a8', rightsStatus: 'copyright-restricted' }),
  Object.freeze({ sourceId: 'INJECTABLE-DRUGS-GUIDE-2011-UPLOADED', pageCount: 928, sourceFileSha256: 'a1daa7a556d9f6ae04765266d9392c20f99f72d8d4695338caf4cc54353e47bc', rightsStatus: 'all-rights-reserved-prior-written-permission-required' }),
  Object.freeze({ sourceId: 'WHO-AWARE-ANTIBIOTIC-BOOK-WEB-ANNEX-INFOGRAPHICS-2022-UPLOADED', pageCount: 160, sourceFileSha256: '1859db03f08e20c64903102b37e226d22c3883841a340127309b4ad790891c35', rightsStatus: 'cc-by-nc-sa-3.0-igo' }),
  Object.freeze({ sourceId: 'BNF-85-MARCH-SEPTEMBER-2023-UPLOADED', pageCount: 1906, sourceFileSha256: 'f695b3c5ec8bc55ef2c32a70951538f499bcceb7c05db23c3005515069a7a49f', rightsStatus: 'all-rights-reserved-prior-written-permission-required' }),
  Object.freeze({ sourceId: 'BNF-FOR-CHILDREN-2022-2023-UPLOADED', pageCount: 1315, sourceFileSha256: '410c624773921538f272d5203190e3034d3ada11c3afc32cc55e526e92f6593b', rightsStatus: 'all-rights-reserved-prior-written-permission-required' })
]);

const MANIFEST_PATHS = Object.freeze([
  'releases/phase-3.10.1/sources/source-01-bpacnz.json',
  'releases/phase-3.10.1/sources/source-02-injectable.json',
  'releases/phase-3.10.1/sources/source-03-who-aware-web-annex-2022.json',
  'releases/phase-3.10.1/sources/source-04-bnf-85-2023.json',
  'releases/phase-3.10.1/sources/source-05-bnfc-2022-2023.json'
]);
const REQUIRED_MANIFEST_POLICIES = Object.freeze([
  'noUploadedPdfBytesInBotRuntime', 'noCopiedCopyrightedMonographs', 'noSyntheticMedicationRecords',
  'noClinicalFactWithoutIraqApplicabilityAndPharmacistReview', 'noCommercialIngestionWithoutReusePermission',
  'missingFromIndexDoesNotMeanUnregisteredOrUnsafe'
]);

function assert(condition, message) {
  if (!condition) throw new Error(`Central source release validation failed: ${message}`);
}
function isObject(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function assertSha256(value, label) {
  assert(typeof value === 'string' && /^[a-f0-9]{64}$/i.test(value), `${label} must be a SHA-256 hex digest`);
}

export function validateCentralSourceManifest(manifest) {
  assert(isObject(manifest), 'manifest must be an object');
  assert(manifest.releaseVersion === CENTRAL_SOURCE_RELEASE_VERSION, 'unexpected releaseVersion');
  assert(manifest.repositoryRole === 'central-source-of-truth', 'unexpected repositoryRole');
  assert(manifest.jurisdiction === 'IQ', 'manifest jurisdiction must be IQ');
  assert(isObject(manifest.catalog), 'manifest catalog descriptor is missing');
  assert(manifest.catalog.path === 'releases/phase-3.10.1/snapshots/approved/medications.catalog.json', 'catalog path mismatch');
  assert(manifest.catalog.catalogVersion === '0.0.0-empty', 'catalog version must remain empty');
  assert(manifest.catalog.status === 'not-populated', 'catalog must remain not-populated');
  assert(manifest.catalog.recordCount === 0, 'catalog recordCount must be zero');
  assert(manifest.catalog.clinicalFactCount === 0, 'catalog clinicalFactCount must be zero');
  assertSha256(manifest.catalog.sha256, 'manifest catalog SHA-256');
  assert(manifest.catalog.sha256 === CENTRAL_SOURCE_RELEASE.resourceDigests.catalogRawSha256, 'catalog raw SHA-256 differs from generated release');
  assert(Array.isArray(manifest.sourceRecords) && manifest.sourceRecords.length === MANIFEST_PATHS.length, 'manifest must list exactly five sources');
  for (let index = 0; index < MANIFEST_PATHS.length; index += 1) {
    assert(manifest.sourceRecords[index] === MANIFEST_PATHS[index], `source path/order mismatch at index ${index}`);
  }
  assert(isObject(manifest.policy), 'manifest policy is missing');
  for (const policy of REQUIRED_MANIFEST_POLICIES) assert(manifest.policy[policy] === true, `manifest policy ${policy} must be true`);
  return true;
}

function validateCatalogPolicies(policy) {
  assert(isObject(policy), 'catalog policy is missing');
  for (const [key, value] of Object.entries(policy)) assert(value === true, `catalog policy ${key} must be true`);
  assert(policy.noSyntheticDrugRecords === true, 'noSyntheticDrugRecords must be true');
  assert(policy.noClinicalFactWithoutEvidence === true, 'noClinicalFactWithoutEvidence must be true');
  assert(Object.keys(policy).some((key) => /clinicalactivation/i.test(key)), 'clinical activation policy is missing');
  assert(Object.keys(policy).some((key) => /commercialingestion/i.test(key)), 'commercial ingestion policy is missing');
  assert(Object.keys(policy).some((key) => /missingfromindexdoesnotmeanunregisteredorunsafe/i.test(key)), 'missing-index safety policy is missing');
}

export function validateCentralCatalog(catalog, manifest = CENTRAL_SOURCE_RELEASE.manifest) {
  assert(isObject(catalog), 'catalog must be an object');
  assert(catalog.catalogVersion === manifest.catalog.catalogVersion, 'catalogVersion mismatch');
  assert(catalog.sourceManifestVersion === manifest.releaseVersion, 'sourceManifestVersion mismatch');
  assert(catalog.jurisdiction === 'IQ', 'catalog jurisdiction must be IQ');
  assert(catalog.status === 'not-populated', 'catalog must remain not-populated');
  assert(Array.isArray(catalog.records) && catalog.records.length === 0, 'catalog must contain zero medication records');
  validateCatalogPolicies(catalog.policy);
  return true;
}

export function validateCentralSourceRecord(record, profile) {
  assert(isObject(record), `${profile.sourceId}: source record must be an object`);
  assert(record.sourceId === profile.sourceId, `${profile.sourceId}: sourceId mismatch`);
  assert(typeof record.title === 'string' && record.title.trim().length > 0, `${profile.sourceId}: title is missing`);
  assert(Number.isInteger(record.pageCount) && record.pageCount === profile.pageCount, `${profile.sourceId}: page count mismatch`);
  assertSha256(record.sourceFileSha256, `${profile.sourceId} sourceFileSha256`);
  assert(record.sourceFileSha256 === profile.sourceFileSha256, `${profile.sourceId}: source PDF fingerprint mismatch`);
  assert(record.contentStorage === 'metadata-only', `${profile.sourceId}: contentStorage must be metadata-only`);
  assert(record.clinicalActivation === false, `${profile.sourceId}: clinicalActivation must remain false`);
  assert(record.clinicalRecordsImported === false, `${profile.sourceId}: clinicalRecordsImported must remain false`);
  assert(record.contentExtracted === false, `${profile.sourceId}: contentExtracted must remain false`);
  assert(record.rightsStatus === profile.rightsStatus, `${profile.sourceId}: rightsStatus mismatch`);
  return true;
}

export function validateCentralSourceRelease(release = CENTRAL_SOURCE_RELEASE) {
  assert(isObject(release), 'release bundle must be an object');
  assert(release.schemaVersion === 1, 'unsupported bundle schemaVersion');
  assert(release.repository === CENTRAL_SOURCE_REPOSITORY, 'repository identity mismatch');
  assert(release.repositoryCommit === CENTRAL_SOURCE_COMMIT, 'repository commit is not the pinned audited commit');
  assert(release.releaseVersion === CENTRAL_SOURCE_RELEASE_VERSION, 'release version mismatch');
  assert(release.status === 'metadata-only', 'release status must be metadata-only');
  assert(release.clinicalActivation === false, 'clinical activation must remain false');
  assert(release.clinicalRecordsImported === false, 'clinical records must remain unimported');
  assert(release.catalogueImportAllowed === false, 'catalogue import must remain disabled');
  validateCentralSourceManifest(release.manifest);
  validateCentralCatalog(release.catalog, release.manifest);
  assert(Array.isArray(release.sources) && release.sources.length === CENTRAL_SOURCE_PROFILES.length, 'release must contain exactly five source records');
  for (let index = 0; index < CENTRAL_SOURCE_PROFILES.length; index += 1) {
    validateCentralSourceRecord(release.sources[index], CENTRAL_SOURCE_PROFILES[index]);
  }
  assert(isObject(release.resourceDigests), 'resource digest audit is missing');
  assertSha256(release.resourceDigests.manifestSha256, 'manifest digest');
  assertSha256(release.resourceDigests.catalogSha256, 'catalog digest');
  assert(release.resourceDigests.catalogRawSha256 === release.manifest.catalog.sha256, 'raw catalog digest mismatch');
  assert(Array.isArray(release.resourceDigests.sourceRecords) && release.resourceDigests.sourceRecords.length === 5, 'source record digests are incomplete');
  assert(release.coverage?.sourceCount === 5 && release.coverage?.totalPages === 4352, 'source coverage summary mismatch');
  return true;
}

export function getCentralMedicalSourceRelease() {
  validateCentralSourceRelease(CENTRAL_SOURCE_RELEASE);
  return CENTRAL_SOURCE_RELEASE;
}

export function getCentralSourceReleaseSummary() {
  const release = getCentralMedicalSourceRelease();
  return Object.freeze({
    status: 'validated-local-release',
    repository: release.repository,
    repositoryCommit: release.repositoryCommit,
    releaseVersion: release.releaseVersion,
    sourceCount: release.coverage.sourceCount,
    expectedPageCount: release.coverage.totalPages,
    catalogRecordCount: release.catalog.records.length,
    clinicalFactCount: release.manifest.catalog.clinicalFactCount,
    clinicalActivation: false,
    clinicalRecordsImported: false,
    catalogueImportAllowed: false,
    networkRequiredAtRuntime: false
  });
}
