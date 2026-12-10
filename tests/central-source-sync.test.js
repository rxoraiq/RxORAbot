import test from 'node:test';
import assert from 'node:assert/strict';
import { CENTRAL_SOURCE_RELEASE } from '../tgcloud/lib/medical-knowledge/central-source-release.js';
import {
  CENTRAL_SOURCE_PROFILES,
  CENTRAL_SOURCE_RELEASE_VERSION,
  validateCentralCatalog,
  validateCentralSourceManifest,
  validateCentralSourceRecord,
  validateCentralSourceRelease,
  getCentralMedicalSourceRelease,
  getCentralSourceReleaseSummary
} from '../tgcloud/lib/medical-knowledge/central-source-sync.js';

const clone = (value) => structuredClone(value);

test('bundled release is pinned to the audited central repository commit and release', () => {
  assert.equal(CENTRAL_SOURCE_RELEASE.repositoryCommit, '3de458c7941eb76a6a7e3cd2ade9ca40e1ba8d70');
  assert.equal(CENTRAL_SOURCE_RELEASE.releaseVersion, CENTRAL_SOURCE_RELEASE_VERSION);
  assert.equal(validateCentralSourceRelease(CENTRAL_SOURCE_RELEASE), true);
});

test('manifest enforces Iraq scope, five exact source paths, empty catalog and safety policies', () => {
  assert.equal(validateCentralSourceManifest(CENTRAL_SOURCE_RELEASE.manifest), true);
  const bad = clone(CENTRAL_SOURCE_RELEASE.manifest);
  bad.policy.noCopiedCopyrightedMonographs = false;
  assert.throws(() => validateCentralSourceManifest(bad), /noCopiedCopyrightedMonographs/);
});

test('actual central catalog is empty and its own policy names are validated semantically', () => {
  assert.equal(validateCentralCatalog(CENTRAL_SOURCE_RELEASE.catalog), true);
  const bad = clone(CENTRAL_SOURCE_RELEASE.catalog);
  bad.records.push({ id: 'synthetic-record' });
  assert.throws(() => validateCentralCatalog(bad), /zero medication records/);
});

test('catalog rejects any policy that is false without assuming a fabricated policy key name', () => {
  const bad = clone(CENTRAL_SOURCE_RELEASE.catalog);
  const key = Object.keys(bad.policy)[0];
  bad.policy[key] = false;
  assert.throws(() => validateCentralCatalog(bad), new RegExp(key));
});

test('all five real source records match canonical IDs, page counts, PDF hashes and rights status', () => {
  assert.equal(CENTRAL_SOURCE_RELEASE.sources.length, 5);
  for (let index = 0; index < CENTRAL_SOURCE_PROFILES.length; index += 1) {
    assert.equal(validateCentralSourceRecord(CENTRAL_SOURCE_RELEASE.sources[index], CENTRAL_SOURCE_PROFILES[index]), true);
  }
  assert.equal(CENTRAL_SOURCE_RELEASE.coverage.totalPages, 4352);
});

test('source records cannot activate clinical use or claim extracted/imported content', () => {
  for (let index = 0; index < CENTRAL_SOURCE_PROFILES.length; index += 1) {
    const bad = clone(CENTRAL_SOURCE_RELEASE.sources[index]);
    bad.clinicalActivation = true;
    assert.throws(() => validateCentralSourceRecord(bad, CENTRAL_SOURCE_PROFILES[index]), /clinicalActivation/);
  }
});

test('source fingerprint tampering is rejected', () => {
  const bad = clone(CENTRAL_SOURCE_RELEASE.sources[2]);
  bad.sourceFileSha256 = '0'.repeat(64);
  assert.throws(() => validateCentralSourceRecord(bad, CENTRAL_SOURCE_PROFILES[2]), /fingerprint mismatch/);
});

test('release bundle rejects changed provenance or activation flags', () => {
  const badCommit = clone(CENTRAL_SOURCE_RELEASE);
  badCommit.repositoryCommit = '0'.repeat(40);
  assert.throws(() => validateCentralSourceRelease(badCommit), /pinned audited commit/);
  const badActivation = clone(CENTRAL_SOURCE_RELEASE);
  badActivation.clinicalRecordsImported = true;
  assert.throws(() => validateCentralSourceRelease(badActivation), /unimported/);
});

test('runtime release summary confirms no GitHub request or clinical activation is required', () => {
  const summary = getCentralSourceReleaseSummary();
  assert.equal(summary.status, 'validated-local-release');
  assert.equal(summary.networkRequiredAtRuntime, false);
  assert.equal(summary.sourceCount, 5);
  assert.equal(summary.expectedPageCount, 4352);
  assert.equal(summary.catalogRecordCount, 0);
  assert.equal(summary.clinicalFactCount, 0);
  assert.equal(summary.clinicalActivation, false);
  assert.equal(summary.catalogueImportAllowed, false);
  assert.equal(getCentralMedicalSourceRelease(), CENTRAL_SOURCE_RELEASE);
});
