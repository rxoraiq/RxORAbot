import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyUploadedSourcePage,
  createUploadedSourceCoverageManifest,
  UPLOADED_SOURCE_PROFILES,
  SOURCE_COVERAGE_ID_ALIASES
} from '../tgcloud/lib/medical-knowledge/source-coverage.js';

const bpacProfile = UPLOADED_SOURCE_PROFILES['BPAC-NZ-ANTIBIOTIC-GUIDE-2023-UPLOADED'];

test('indexes bpac antibiotic topics and relevant data fields without retaining page text', () => {
  const page = classifyUploadedSourcePage('BPAC-NZ-ANTIBIOTIC-GUIDE-2023-UPLOADED', 'Respiratory infection. First-line antibiotic, oral dose and duration. Children and antimicrobial resistance.');
  assert.ok(page.topicTags.includes('respiratory'));
  assert.ok(page.topicTags.includes('stewardship'));
  assert.ok(page.fieldSignals.includes('firstLineOrAlternative'));
  assert.ok(page.fieldSignals.includes('doseAndFrequency'));
  assert.equal(page.contentStored, false);
  assert.equal(page.rawTextRetained, false);
  assert.equal(page.clinicalUseEligible, false);
});

test('indexes WHO AWaRe using the central ID and retains the legacy alias', () => {
  const canonicalId = 'WHO-AWARE-ANTIBIOTIC-BOOK-WEB-ANNEX-INFOGRAPHICS-2022-UPLOADED';
  const legacyId = 'WHO-AWARE-BOOK-2022-UPLOADED';
  const text = 'Community-acquired pneumonia. Access, Watch, Reserve. Antibiotic dose and duration in children.';
  const page = classifyUploadedSourcePage(canonicalId, text);
  const legacyPage = classifyUploadedSourcePage(legacyId, text);
  assert.equal(page.sourceId, canonicalId);
  assert.equal(legacyPage.sourceId, canonicalId);
  assert.ok(page.topicTags.includes('respiratory'));
  assert.ok(page.topicTags.includes('stewardship'));
  assert.equal(UPLOADED_SOURCE_PROFILES[canonicalId].rightsStatus, 'cc-by-nc-sa-3.0-igo');
  assert.equal(SOURCE_COVERAGE_ID_ALIASES[legacyId], canonicalId);
});

test('indexes injectable preparation, dilution, compatibility and stability signals', () => {
  const page = classifyUploadedSourcePage('INJECTABLE-DRUGS-GUIDE-2011-UPLOADED', 'Reconstitution and dilution. Administration by infusion. Compatibility and stability after preparation.');
  assert.ok(page.topicTags.includes('compatibility'));
  assert.ok(page.topicTags.includes('stability'));
  for (const key of ['reconstitution', 'dilution', 'administration', 'compatibility', 'stability']) assert.ok(page.fieldSignals.includes(key));
});

test('indexes BNF 85 with central ID while preserving the previous mismatch alias', () => {
  const canonicalId = 'BNF-85-MARCH-SEPTEMBER-2023-UPLOADED';
  const legacyId = 'BNF-UPLOADED-MISMATCH';
  const text = 'Indications and dose. Contra-indications, cautions, side-effects and interactions. Pregnancy and children.';
  const page = classifyUploadedSourcePage(canonicalId, text);
  const legacyPage = classifyUploadedSourcePage(legacyId, text);
  for (const key of ['indication', 'dosage', 'contraindications', 'cautions', 'interactions', 'adverseEffects', 'specialPopulations']) assert.ok(page.fieldSignals.includes(key));
  assert.equal(page.sourceId, canonicalId);
  assert.equal(legacyPage.sourceId, canonicalId);
  assert.equal(UPLOADED_SOURCE_PROFILES[canonicalId].provenanceStatus, 'quarantined-provenance-conflict');
});

test('indexes BNFC paediatric domains and data fields without clinical activation', () => {
  const id = 'BNF-FOR-CHILDREN-2022-2023-UPLOADED';
  const page = classifyUploadedSourcePage(id, 'Paediatric dosage in children and neonates by age and weight. Oral route, contraindications, cautions and monitoring.');
  assert.ok(page.topicTags.includes('paediatricFormulary'));
  assert.ok(page.topicTags.includes('neonatalCare'));
  for (const key of ['paediatricDosage', 'ageAndWeightBand', 'route', 'contraindications', 'cautions', 'monitoring']) assert.ok(page.fieldSignals.includes(key));
  assert.equal(page.clinicalUseEligible, false);
  assert.equal(UPLOADED_SOURCE_PROFILES[id].expectedPages, 1315);
  assert.equal(UPLOADED_SOURCE_PROFILES[id].rightsStatus, 'all-rights-reserved-prior-written-permission-required');
});

test('all five profiles match the Phase 3.10.1 central source fingerprints and page counts', () => {
  const expected = [
    ['BPAC-NZ-ANTIBIOTIC-GUIDE-2023-UPLOADED', 43, 'f6104e33b8e6919b9a4a27f7d95c2a3b3809aa416dfc7a2ac2e174de2746d8a8'],
    ['INJECTABLE-DRUGS-GUIDE-2011-UPLOADED', 928, 'a1daa7a556d9f6ae04765266d9392c20f99f72d8d4695338caf4cc54353e47bc'],
    ['WHO-AWARE-ANTIBIOTIC-BOOK-WEB-ANNEX-INFOGRAPHICS-2022-UPLOADED', 160, '1859db03f08e20c64903102b37e226d22c3883841a340127309b4ad790891c35'],
    ['BNF-85-MARCH-SEPTEMBER-2023-UPLOADED', 1906, 'f695b3c5ec8bc55ef2c32a70951538f499bcceb7c05db23c3005515069a7a49f'],
    ['BNF-FOR-CHILDREN-2022-2023-UPLOADED', 1315, '410c624773921538f272d5203190e3034d3ada11c3afc32cc55e526e92f6593b']
  ];
  assert.equal(expected.reduce((sum, item) => sum + item[1], 0), 4352);
  for (const [id, pages, hash] of expected) {
    assert.equal(UPLOADED_SOURCE_PROFILES[id].expectedPages, pages, `${id} page count`);
    assert.equal(UPLOADED_SOURCE_PROFILES[id].expectedSourceSha256, hash, `${id} source hash`);
  }
});

test('manifest enforces exact page coverage, central source hash and page-level hashes only', () => {
  const manifest = createUploadedSourceCoverageManifest({
    sourceId: 'BPAC-NZ-ANTIBIOTIC-GUIDE-2023-UPLOADED',
    sourceFileSha256: bpacProfile.expectedSourceSha256,
    pages: Array.from({ length: 43 }, (_, i) => `Page ${i + 1}: Respiratory infection and antibiotic dose.`),
    actualPageCount: 43
  });
  assert.equal(manifest.pageCoverageComplete, true);
  assert.equal(manifest.sourceId, 'BPAC-NZ-ANTIBIOTIC-GUIDE-2023-UPLOADED');
  assert.equal(manifest.indexedPageCount, 43);
  assert.equal(manifest.pages[0].pageNumber, 1);
  assert.equal(manifest.pages[42].pageNumber, 43);
  assert.equal(manifest.contentStored, false);
  assert.equal(manifest.catalogueImportAllowed, false);
  assert.match(manifest.pages[0].pageTextSha256, /^[a-f0-9]{64}$/);
});

test('manifest rejects page-count mismatch, expected-page mismatch, unknown source and invalid or wrong hash', () => {
  assert.throws(() => createUploadedSourceCoverageManifest({ sourceId: 'missing', sourceFileSha256: bpacProfile.expectedSourceSha256, pages: ['x'], actualPageCount: 1 }), /Unknown uploaded source/);
  assert.throws(() => createUploadedSourceCoverageManifest({ sourceId: 'BPAC-NZ-ANTIBIOTIC-GUIDE-2023-UPLOADED', sourceFileSha256: bpacProfile.expectedSourceSha256, pages: ['x'], actualPageCount: 2 }), /does not match/);
  assert.throws(() => createUploadedSourceCoverageManifest({ sourceId: 'BPAC-NZ-ANTIBIOTIC-GUIDE-2023-UPLOADED', sourceFileSha256: bpacProfile.expectedSourceSha256, pages: Array.from({ length: 42 }, () => 'x'), actualPageCount: 42 }), /Expected 43 pages/);
  assert.throws(() => createUploadedSourceCoverageManifest({ sourceId: 'BPAC-NZ-ANTIBIOTIC-GUIDE-2023-UPLOADED', sourceFileSha256: 'bad', pages: Array.from({ length: 43 }, () => 'x'), actualPageCount: 43 }), /SHA-256 hex digest/);
  assert.throws(() => createUploadedSourceCoverageManifest({ sourceId: 'BPAC-NZ-ANTIBIOTIC-GUIDE-2023-UPLOADED', sourceFileSha256: 'a'.repeat(64), pages: Array.from({ length: 43 }, () => 'x'), actualPageCount: 43 }), /does not match central manifest/);
});
