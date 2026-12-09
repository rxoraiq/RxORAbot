import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createIqProductVerificationCandidate,
  canPublishIqProductVerificationCandidate,
  IQ_PRODUCT_VERIFICATION_OUTCOME
} from '../tgcloud/lib/medical-knowledge/iq-product-verification.js';

const evidence = {
  sourceLocator: 'https://gudea.gov.iq/',
  observedAt: '2026-12-10T10:30:00+03:00',
  verificationMethod: 'manual-qr-verification',
  reviewerRole: 'authorized-verifier',
  qrPayloadSha256: 'a'.repeat(64)
};

test('found GUDEA result becomes a review-only local candidate', () => {
  const result = createIqProductVerificationCandidate({
    candidateId: 'iq-candidate-001',
    verificationOutcome: IQ_PRODUCT_VERIFICATION_OUTCOME.FOUND,
    evidence,
    product: {
      productName: 'Observed product name',
      activeIngredients: ['Ingredient A', 'Ingredient A'],
      dosageForm: 'tablet'
    },
    priceObservation: { amount: 1250, currency: 'IQD', packBasis: 'one pack' }
  });
  assert.equal(result.sourceId, 'IQ-GUDEA');
  assert.equal(result.marketMatchStatus, 'manual-local-verification-candidate');
  assert.equal(result.product.activeIngredients.length, 1);
  assert.equal(result.priceObservation.priceKind, 'official-patient-price');
  assert.equal(result.catalogImportAllowed, false);
  assert.equal(result.publicDisplayAllowed, false);
  assert.equal(result.clinicalUseEligible, false);
  assert.equal(result.writesPerformed, false);
});

test('not-found lookup never becomes an unregistered or unsafe conclusion', () => {
  const result = createIqProductVerificationCandidate({
    candidateId: 'iq-candidate-002',
    verificationOutcome: IQ_PRODUCT_VERIFICATION_OUTCOME.NOT_FOUND,
    evidence
  });
  assert.equal(result.marketMatchStatus, 'not-found-in-this-lookup-only');
  assert.equal(result.product, null);
  assert.match(result.limitations[1], /not evidence of non-registration/);
});

test('inconclusive lookup remains inconclusive and cannot carry product facts', () => {
  const result = createIqProductVerificationCandidate({
    candidateId: 'iq-candidate-003',
    verificationOutcome: IQ_PRODUCT_VERIFICATION_OUTCOME.INCONCLUSIVE,
    evidence
  });
  assert.equal(result.marketMatchStatus, 'verification-inconclusive');
  assert.throws(() => createIqProductVerificationCandidate({
    candidateId: 'iq-candidate-004',
    verificationOutcome: IQ_PRODUCT_VERIFICATION_OUTCOME.INCONCLUSIVE,
    evidence,
    product: { productName: 'Do not accept' }
  }), /allowed only when verificationOutcome is found/);
});

test('rejects non-GUDEA URLs and insecure source locators', () => {
  for (const sourceLocator of ['http://gudea.gov.iq/', 'https://example.com/', 'javascript:alert(1)']) {
    assert.throws(() => createIqProductVerificationCandidate({
      candidateId: 'iq-candidate-005',
      verificationOutcome: IQ_PRODUCT_VERIFICATION_OUTCOME.NOT_FOUND,
      evidence: { ...evidence, sourceLocator }
    }), /official gudea.gov.iq HTTPS domain/);
  }
});

test('rejects untyped or non-IQD price observations', () => {
  assert.throws(() => createIqProductVerificationCandidate({
    candidateId: 'iq-candidate-006',
    verificationOutcome: IQ_PRODUCT_VERIFICATION_OUTCOME.FOUND,
    evidence,
    product: { productName: 'Observed product' },
    priceObservation: { amount: 10, currency: 'USD', packBasis: 'one pack' }
  }), /must use IQD/);
});

test('rejects clinical or publication fields instead of silently accepting them', () => {
  assert.throws(() => createIqProductVerificationCandidate({
    candidateId: 'iq-candidate-007',
    verificationOutcome: IQ_PRODUCT_VERIFICATION_OUTCOME.FOUND,
    evidence,
    product: { productName: 'Observed product', registrationStatus: 'registered' }
  }), /not an allowed field/);
  assert.equal(canPublishIqProductVerificationCandidate(), false);
});
