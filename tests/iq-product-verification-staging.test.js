import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createIqProductVerificationStagingBatch,
  IQ_PRODUCT_VERIFICATION_STAGING_VERSION
} from '../tgcloud/lib/medical-knowledge/iq-product-verification-staging.js';
import {
  createIqProductVerificationCandidate,
  IQ_PRODUCT_VERIFICATION_OUTCOME
} from '../tgcloud/lib/medical-knowledge/iq-product-verification.js';

const evidence = {
  sourceLocator: 'https://gudea.gov.iq/',
  observedAt: '2026-12-10T10:30:00+03:00',
  verificationMethod: 'manual-qr-verification',
  reviewerRole: 'authorized-verifier',
  qrPayloadSha256: 'a'.repeat(64)
};

function foundCandidate(candidateId = 'candidate-001', productName = 'Observed product') {
  return createIqProductVerificationCandidate({
    candidateId,
    verificationOutcome: IQ_PRODUCT_VERIFICATION_OUTCOME.FOUND,
    evidence,
    product: { productName, activeIngredients: ['Example ingredient'], strength: '500 mg', dosageForm: 'tablet' },
    priceObservation: { amount: 1250, currency: 'IQD', packBasis: 'one pack of 20 tablets' }
  });
}

function notFoundCandidate(candidateId = 'candidate-002') {
  return createIqProductVerificationCandidate({
    candidateId,
    verificationOutcome: IQ_PRODUCT_VERIFICATION_OUTCOME.NOT_FOUND,
    evidence
  });
}

test('stages and revalidates valid GUDEA observations without catalog activation', () => {
  const result = createIqProductVerificationStagingBatch({ batchId: 'batch-001', candidates: [foundCandidate()] });
  assert.equal(result.schemaVersion, IQ_PRODUCT_VERIFICATION_STAGING_VERSION);
  assert.equal(result.batchStatus, 'ready-for-review');
  assert.equal(result.summary.stagedForReview, 1);
  assert.equal(result.records[0].catalogImportAllowed, false);
  assert.equal(result.approvedForCatalogImport, false);
  assert.equal(result.catalogWritesPerformed, false);
});

test('retains not-found as lookup history, not a product-registration conclusion', () => {
  const result = createIqProductVerificationStagingBatch({ batchId: 'batch-002', candidates: [notFoundCandidate()] });
  assert.equal(result.summary.notFoundLookupOnly, 1);
  assert.equal(result.records[0].product, null);
  assert.equal(result.records[0].marketMatchStatus, 'not-found-in-this-lookup-only');
});

test('collapses identical duplicate candidate IDs deterministically', () => {
  const candidate = foundCandidate();
  const result = createIqProductVerificationStagingBatch({ batchId: 'batch-003', candidates: [candidate, candidate] });
  assert.equal(result.records.length, 1);
  assert.deepEqual(result.identicalDuplicateCandidateIds, ['candidate-001']);
  assert.equal(result.summary.identicalDuplicatesCollapsed, 1);
  assert.equal(result.batchStatus, 'needs-review');
});

test('quarantines every entry when the same candidate ID has conflicting content', () => {
  const result = createIqProductVerificationStagingBatch({
    batchId: 'batch-004',
    candidates: [foundCandidate('candidate-conflict', 'Product A'), foundCandidate('candidate-conflict', 'Product B')]
  });
  assert.equal(result.records.length, 0);
  assert.deepEqual(result.conflictingCandidateIds, ['candidate-conflict']);
  assert.equal(result.summary.rejected, 2);
});

test('rejects candidates with tampered safety flags or clinical fields', () => {
  const unsafe = { ...foundCandidate(), catalogImportAllowed: true };
  const withClinicalField = { ...foundCandidate('candidate-clinical'), dose: '500 mg twice daily' };
  const result = createIqProductVerificationStagingBatch({ batchId: 'batch-005', candidates: [unsafe, withClinicalField] });
  assert.equal(result.records.length, 0);
  assert.equal(result.rejectedRecords.length, 2);
});

test('rejects tampered price publication state and nested unapproved evidence fields', () => {
  const priceTampered = { ...foundCandidate('candidate-price') };
  priceTampered.priceObservation = { ...priceTampered.priceObservation, displayAllowed: true };
  const evidenceTampered = { ...notFoundCandidate('candidate-evidence') };
  evidenceTampered.evidence = { ...evidenceTampered.evidence, patientName: 'not allowed' };
  const result = createIqProductVerificationStagingBatch({ batchId: 'batch-price', candidates: [priceTampered, evidenceTampered] });
  assert.equal(result.records.length, 0);
  assert.equal(result.rejectedRecords.length, 2);
});

test('rejects wrong-source and malformed candidates but preserves valid records', () => {
  const wrongSource = { ...foundCandidate('candidate-wrong-source'), sourceId: 'NLM-DAILYMED-SPL-API' };
  const result = createIqProductVerificationStagingBatch({ batchId: 'batch-006', candidates: [wrongSource, notFoundCandidate('candidate-good')] });
  assert.equal(result.records.length, 1);
  assert.equal(result.rejectedRecords.length, 1);
  assert.equal(result.batchStatus, 'needs-review');
});

test('enforces a bounded, non-empty batch input', () => {
  assert.throws(() => createIqProductVerificationStagingBatch({ batchId: 'empty', candidates: [] }), /between 1 and 500/);
  assert.throws(() => createIqProductVerificationStagingBatch({ batchId: 'bad', candidates: [], extra: true }), /not an allowed field/);
});
