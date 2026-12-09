import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DRUG_SAFETY_DOMAINS,
  DRUG_SAFETY_ENGINE_STATUS,
  DRUG_SAFETY_ENGINE_VERSION,
  createDrugSafetyAssessment,
  getDrugSafetyDomain
} from '../tgcloud/lib/medical-knowledge/drug-safety-engine.js';
import { CLINICAL_DOMAINS, KNOWLEDGE_STATUS } from '../tgcloud/lib/medical-knowledge/contracts.js';

const openFdaContraindication = (overrides = {}) => ({
  id: 'FACT-CONTRA-001',
  domain: 'contraindication',
  status: KNOWLEDGE_STATUS.VERIFIED,
  jurisdiction: 'US',
  populationScope: 'adult',
  effectiveFrom: '2026-01-01',
  evidence: {
    sourceId: 'FDA-OPENFDA-SPL',
    sourceVersion: '2026-12-01',
    locator: 'SPL set ID / contraindications section',
    retrievedAt: '2026-12-09'
  },
  review: { status: 'approved', reviewedAt: '2026-12-08', reviewerRole: 'clinical-pharmacist' },
  ...overrides
});

const confirmedRecord = (facts = []) => ({ id: 'MED-TEST-001', facts });

 test('safety framework exposes every required domain explicitly', () => {
  const ids = DRUG_SAFETY_DOMAINS.map((item) => item.id);
  assert.deepEqual(ids, [
    'interactions', 'allergy-screening', 'contraindications', 'precautions',
    'duplicate-therapy', 'renal-adjustment', 'hepatic-adjustment', 'pregnancy',
    'lactation', 'pediatric-safety', 'adverse-effects', 'monitoring'
  ]);
  assert.ok(DRUG_SAFETY_DOMAINS.every((item) => CLINICAL_DOMAINS.includes(item.knowledgeDomain)));
});

test('empty safety assessment fails closed across every domain', () => {
  const result = createDrugSafetyAssessment();
  assert.equal(result.engineVersion, DRUG_SAFETY_ENGINE_VERSION);
  assert.equal(result.assessmentStatus, 'not-performed');
  assert.equal(result.coverageStatus, 'unavailable');
  assert.equal(result.clinicalClearance, false);
  assert.equal(result.requiresProfessionalReview, true);
  assert.equal(result.domains.length, DRUG_SAFETY_DOMAINS.length);
  assert.ok(result.domains.every((domain) => domain.status === 'unavailable' && domain.checked === false && domain.clinicalResult === null));
});

test('candidate medication records are not treated as confirmed identities', () => {
  const result = createDrugSafetyAssessment({ medicationRecords: [confirmedRecord([openFdaContraindication()])] });
  const contraindications = result.domains.find((domain) => domain.id === 'contraindications');
  assert.equal(result.confirmedMedicationCount, 0);
  assert.equal(contraindications.status, 'unavailable');
  assert.equal(contraindications.reason, 'no_confirmed_medication_identity');
});

test('only explicitly identity-confirmed medication records contribute evidence', () => {
  const result = createDrugSafetyAssessment({
    medicationRecords: [confirmedRecord([openFdaContraindication()])],
    identityConfirmedMedicationIds: ['MED-TEST-001'],
    jurisdiction: 'US',
    populationScope: 'adult',
    asOf: '2026-12-09'
  });
  const contraindications = result.domains.find((domain) => domain.id === 'contraindications');
  assert.equal(result.confirmedMedicationCount, 1);
  assert.equal(contraindications.evidenceCount, 1);
  assert.equal(contraindications.status, 'unavailable');
  assert.equal(contraindications.checked, false);
  assert.equal(contraindications.clinicalResult, null);
});

test('openFDA label evidence cannot become an interaction or safety decision', () => {
  const result = createDrugSafetyAssessment({
    medicationRecords: [confirmedRecord([openFdaContraindication({ domain: 'interaction' })])],
    identityConfirmedMedicationIds: ['MED-TEST-001'],
    jurisdiction: 'US', populationScope: 'adult', asOf: '2026-12-09'
  });
  const interactions = result.domains.find((domain) => domain.id === 'interactions');
  assert.equal(interactions.status, 'unavailable');
  assert.equal(interactions.reason, 'source_domain_not_covered');
  assert.equal(result.mayDeclareNoInteraction, false);
});

test('commercial vendor evidence stays unavailable while licence permissions are unresolved', () => {
  const fact = openFdaContraindication({
    domain: 'interaction',
    jurisdiction: 'IQ',
    evidence: {
      sourceId: 'FDB-MEDKNOWLEDGE', sourceVersion: 'vendor-demo',
      locator: 'interaction module sample', retrievedAt: '2026-12-09'
    }
  });
  const result = createDrugSafetyAssessment({
    medicationRecords: [confirmedRecord([fact])],
    identityConfirmedMedicationIds: ['MED-TEST-001'],
    jurisdiction: 'IQ', populationScope: 'adult', asOf: '2026-12-09'
  });
  const interactions = result.domains.find((domain) => domain.id === 'interactions');
  assert.equal(interactions.status, 'unavailable');
  assert.equal(interactions.reason, 'source_not_approved_for_commercial_ingestion');
});

test('missing clinical review remains needs-review and never becomes a clearance', () => {
  const result = createDrugSafetyAssessment({
    medicationRecords: [confirmedRecord([openFdaContraindication({ review: { status: 'pending' } })])],
    identityConfirmedMedicationIds: ['MED-TEST-001'],
    jurisdiction: 'US', populationScope: 'adult', asOf: '2026-12-09'
  });
  const contraindications = result.domains.find((domain) => domain.id === 'contraindications');
  assert.equal(contraindications.status, DRUG_SAFETY_ENGINE_STATUS.NEEDS_REVIEW);
  assert.equal(contraindications.checked, false);
  assert.equal(result.clinicalClearance, false);
});

test('pending knowledge facts remain explicitly in needs-review state', () => {
  const result = createDrugSafetyAssessment({
    medicationRecords: [confirmedRecord([openFdaContraindication({ status: KNOWLEDGE_STATUS.PENDING_REVIEW })])],
    identityConfirmedMedicationIds: ['MED-TEST-001'],
    jurisdiction: 'US', populationScope: 'adult', asOf: '2026-12-09'
  });
  const contraindications = result.domains.find((domain) => domain.id === 'contraindications');
  assert.equal(contraindications.status, DRUG_SAFETY_ENGINE_STATUS.NEEDS_REVIEW);
  assert.equal(result.coverageStatus, 'needs-review');
  assert.equal(contraindications.checked, false);
});

test('conflicting and expired evidence remain explicit non-clear statuses', () => {
  for (const [status, expected] of [
    [KNOWLEDGE_STATUS.CONFLICTING, DRUG_SAFETY_ENGINE_STATUS.CONFLICTING],
    [KNOWLEDGE_STATUS.EXPIRED, DRUG_SAFETY_ENGINE_STATUS.EXPIRED]
  ]) {
    const result = createDrugSafetyAssessment({
      medicationRecords: [confirmedRecord([openFdaContraindication({ status })])],
      identityConfirmedMedicationIds: ['MED-TEST-001'],
      jurisdiction: 'US', populationScope: 'adult', asOf: '2026-12-09'
    });
    assert.equal(result.domains.find((domain) => domain.id === 'contraindications').status, expected);
    assert.equal(result.coverageStatus, status === KNOWLEDGE_STATUS.CONFLICTING ? 'conflicting-evidence' : 'expired-evidence');
  }
});

test('jurisdiction and population mismatches cannot produce a positive safety state', () => {
  const fact = openFdaContraindication({ jurisdiction: 'US', populationScope: 'adult' });
  const jurisdictionMismatch = createDrugSafetyAssessment({
    medicationRecords: [confirmedRecord([fact])],
    identityConfirmedMedicationIds: ['MED-TEST-001'],
    jurisdiction: 'IQ', populationScope: 'adult', asOf: '2026-12-09'
  });
  const populationMismatch = createDrugSafetyAssessment({
    medicationRecords: [confirmedRecord([fact])],
    identityConfirmedMedicationIds: ['MED-TEST-001'],
    jurisdiction: 'US', populationScope: 'pediatric', asOf: '2026-12-09'
  });
  const jurisdictionDomain = jurisdictionMismatch.domains.find((domain) => domain.id === 'contraindications');
  const populationDomain = populationMismatch.domains.find((domain) => domain.id === 'contraindications');
  assert.equal(jurisdictionDomain.reason, 'source_jurisdiction_mismatch');
  assert.equal(populationDomain.reason, 'source_population_scope_mismatch');
  for (const result of [jurisdictionMismatch, populationMismatch]) {
    assert.equal(result.clinicalClearance, false);
    assert.ok(result.domains.every((domain) => domain.checked === false));
    assert.ok(result.domains.every((domain) => domain.clinicalResult === null));
  }
});

test('safety framework never declares no interaction, no allergy or no contraindication', () => {
  const result = createDrugSafetyAssessment({
    medicationRecords: [confirmedRecord([])],
    identityConfirmedMedicationIds: ['MED-TEST-001']
  });
  assert.equal(result.mayDeclareNoInteraction, false);
  assert.equal(result.mayDeclareNoAllergy, false);
  assert.equal(result.mayDeclareNoContraindication, false);
  assert.equal(result.mayDeclareNoDuplicateTherapy, false);
  assert.equal(result.clinicalClearance, false);
});

test('unknown domain lookup returns null', () => {
  assert.equal(getDrugSafetyDomain('not-a-domain'), null);
  assert.equal(getDrugSafetyDomain('duplicate-therapy').knowledgeDomain, 'duplicate-therapy');
});

test('invalid assessment containers and medication identity inputs are rejected', () => {
  assert.throws(() => createDrugSafetyAssessment(null), /input must be an object/);
  assert.throws(() => createDrugSafetyAssessment([]), /input must be an object/);
  assert.throws(() => createDrugSafetyAssessment({ medicationRecords: {} }), /must be an array/);
  assert.throws(() => createDrugSafetyAssessment({ identityConfirmedMedicationIds: [null] }), /non-empty string/);
  assert.throws(() => createDrugSafetyAssessment({ medicationRecords: [{}] }), /id must be a non-empty string/);
  assert.throws(() => createDrugSafetyAssessment({ medicationRecords: [{ id: 'M1', facts: {} }] }), /facts must be an array/);
});
