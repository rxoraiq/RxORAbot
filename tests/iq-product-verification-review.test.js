import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createIqProductVerificationReviewPacket,
  IQ_PRODUCT_VERIFICATION_REVIEW_DECISION
} from '../tgcloud/lib/medical-knowledge/iq-product-verification-review.js';
import {
  createIqProductVerificationCandidate,
  IQ_PRODUCT_VERIFICATION_OUTCOME
} from '../tgcloud/lib/medical-knowledge/iq-product-verification.js';
import {
  createIqProductVerificationStagingBatch
} from '../tgcloud/lib/medical-knowledge/iq-product-verification-staging.js';

const evidence = {
  sourceLocator: 'https://gudea.gov.iq/',
  observedAt: '2026-12-10T10:30:00+03:00',
  verificationMethod: 'manual-qr-verification',
  reviewerRole: 'authorized-verifier',
  qrPayloadSha256: 'a'.repeat(64)
};

function candidate(candidateId, outcome = IQ_PRODUCT_VERIFICATION_OUTCOME.FOUND) {
  return createIqProductVerificationCandidate({
    candidateId,
    verificationOutcome: outcome,
    evidence,
    ...(outcome === IQ_PRODUCT_VERIFICATION_OUTCOME.FOUND
      ? { product: { productName: 'Observed product', activeIngredients: ['Ingredient A'], dosageForm: 'tablet' } }
      : {})
  });
}

function stagingPacket(records = [candidate('iq-candidate-001')]) {
  return createIqProductVerificationStagingBatch({ batchId: 'gudea-batch-001', candidates: records });
}

function decision(candidateId, overrides = {}) {
  return {
    candidateId,
    decision: IQ_PRODUCT_VERIFICATION_REVIEW_DECISION.OBSERVATION_CONFIRMED,
    reviewRecordId: `review-${candidateId}`,
    reviewerRole: 'pharmacist-reviewer',
    reviewedAt: '2026-12-10T12:00:00+03:00',
    reason: 'Source observation and transcription were checked.',
    ...overrides
  };
}

test('confirmed observation remains review-only and cannot enter catalogue or clinical use', () => {
  const result = createIqProductVerificationReviewPacket({
    stagingPacket: stagingPacket(),
    decisions: [decision('iq-candidate-001')]
  });
  assert.equal(result.batchStatus, 'observations-reviewed-only');
  assert.equal(result.summary.observationConfirmed, 1);
  assert.equal(result.records[0].reviewStatus, 'observation-confirmed');
  assert.equal(result.approvedForCatalogImport, false);
  assert.equal(result.catalogWritesPerformed, false);
  assert.equal(result.publicDisplayAllowed, false);
  assert.equal(result.clinicalActivationAllowed, false);
  assert.equal(result.sourceReusePermissionGranted, false);
  assert.equal(result.reviewerAuthenticationPerformed, false);
  assert.equal(result.reviewerCredentialsVerified, false);
  assert.equal(result.networkRequestsPerformed, false);
  assert.match(result.limitations[4], /not authenticated or verified/);
});

test('confirmed not-found observation remains a lookup outcome, not registration status', () => {
  const result = createIqProductVerificationReviewPacket({
    stagingPacket: stagingPacket([candidate('iq-not-found', IQ_PRODUCT_VERIFICATION_OUTCOME.NOT_FOUND)]),
    decisions: [decision('iq-not-found')]
  });
  assert.equal(result.records[0].candidate.verificationOutcome, 'not-found-in-lookup');
  assert.equal(result.records[0].candidate.marketMatchStatus, 'not-found-in-this-lookup-only');
  assert.equal(result.records[0].reviewStatus, 'observation-confirmed');
  assert.match(result.limitations[1], /not a legal determination/);
});

test('partial decisions leave all unreviewed candidates pending', () => {
  const result = createIqProductVerificationReviewPacket({
    stagingPacket: stagingPacket([candidate('iq-one'), candidate('iq-two', IQ_PRODUCT_VERIFICATION_OUTCOME.INCONCLUSIVE)]),
    decisions: [decision('iq-one', { decision: IQ_PRODUCT_VERIFICATION_REVIEW_DECISION.FOLLOW_UP_REQUIRED })]
  });
  assert.equal(result.batchStatus, 'partially-reviewed');
  assert.equal(result.summary.reviewedCandidates, 1);
  assert.equal(result.summary.pendingCandidates, 1);
  assert.equal(result.summary.followUpRequired, 1);
  assert.equal(result.records.find((item) => item.candidate.candidateId === 'iq-two').reviewStatus, 'pending-human-review');
});

test('observation rejection rejects the submitted record only', () => {
  const result = createIqProductVerificationReviewPacket({
    stagingPacket: stagingPacket(),
    decisions: [decision('iq-candidate-001', { decision: IQ_PRODUCT_VERIFICATION_REVIEW_DECISION.OBSERVATION_REJECTED, reason: 'Evidence was incomplete and could not be matched.' })]
  });
  assert.equal(result.batchStatus, 'reviewed-with-rejections');
  assert.equal(result.summary.observationRejected, 1);
  assert.equal(result.records[0].candidate.candidateOnly, true);
  assert.equal(result.clinicalActivationAllowed, false);
});

test('rejects a tampered staging safety flag', () => {
  const packet = stagingPacket();
  assert.throws(() => createIqProductVerificationReviewPacket({
    stagingPacket: { ...packet, clinicalActivationAllowed: true }
  }), /safety contract/);
});

test('rejects a candidate with tampered clinical or publication fields', () => {
  const packet = stagingPacket();
  const tampered = {
    ...packet,
    records: [{ ...packet.records[0], clinicalUseEligible: true }]
  };
  assert.throws(() => createIqProductVerificationReviewPacket({ stagingPacket: tampered }), /review-only contract/);
});

test('rejects a candidate with an injected product registration assertion', () => {
  const packet = stagingPacket();
  const tampered = {
    ...packet,
    records: [{
      ...packet.records[0],
      product: { ...packet.records[0].product, registrationStatus: 'registered' }
    }]
  };
  assert.throws(() => createIqProductVerificationReviewPacket({ stagingPacket: tampered }), /not an allowed field/);
});

test('rejects duplicate decisions for one candidate', () => {
  assert.throws(() => createIqProductVerificationReviewPacket({
    stagingPacket: stagingPacket(),
    decisions: [decision('iq-candidate-001'), decision('iq-candidate-001', { reviewRecordId: 'review-second' })]
  }), /Duplicate review decision/);
});

test('rejects unknown candidate IDs and duplicate review record IDs', () => {
  assert.throws(() => createIqProductVerificationReviewPacket({
    stagingPacket: stagingPacket(), decisions: [decision('unknown')]
  }), /does not exist/);
  assert.throws(() => createIqProductVerificationReviewPacket({
    stagingPacket: stagingPacket([candidate('iq-one'), candidate('iq-two')]),
    decisions: [decision('iq-one'), decision('iq-two', { reviewRecordId: 'review-iq-one' })]
  }), /reviewRecordId must be unique/);
});

test('requires an offset-aware timestamp and a reason of at least ten characters', () => {
  assert.throws(() => createIqProductVerificationReviewPacket({
    stagingPacket: stagingPacket(), decisions: [decision('iq-candidate-001', { reviewedAt: '2026-12-10' })]
  }), /offset-aware ISO timestamp/);
  assert.throws(() => createIqProductVerificationReviewPacket({
    stagingPacket: stagingPacket(), decisions: [decision('iq-candidate-001', { reason: 'ok' })]
  }), /10-1000 characters/);
});

test('rejects impossible calendar dates in review timestamps', () => {
  assert.throws(() => createIqProductVerificationReviewPacket({
    stagingPacket: stagingPacket(),
    decisions: [decision('iq-candidate-001', { reviewedAt: '2026-02-31T12:00:00+03:00' })]
  }), /valid timestamp/);
});

test('rejects inconsistent staging summaries before review', () => {
  const packet = stagingPacket();
  assert.throws(() => createIqProductVerificationReviewPacket({
    stagingPacket: { ...packet, summary: { ...packet.summary, found: 0 } }
  }), /outcome counts/);
});
