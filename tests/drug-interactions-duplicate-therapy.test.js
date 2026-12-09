import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createDrugInteractionReview,
  createDuplicateTherapyReview,
  INTERACTION_REVIEW_STATUS,
  DUPLICATE_THERAPY_STATUS
} from '../tgcloud/lib/medical-knowledge/drug-interactions-duplicate-therapy.js';
import { KNOWLEDGE_STATUS } from '../tgcloud/lib/medical-knowledge/contracts.js';

const medicines = [
  { id: 'MED-A', ingredients: ['Amoxicillin'] },
  { id: 'MED-B', ingredients: ['Clavulanic acid', 'amoxicillin'] },
  { id: 'MED-C', ingredients: ['Metformin'] }
];

function pairFact(overrides = {}) {
  return {
    id: 'PAIR-FACT-1',
    domain: 'interaction',
    medicationRecordIds: ['MED-A', 'MED-B'],
    status: KNOWLEDGE_STATUS.VERIFIED,
    jurisdiction: 'IQ',
    populationScope: 'adult',
    effectiveFrom: '2026-01-01',
    evidence: {
      sourceId: 'FDB-MEDKNOWLEDGE',
      sourceVersion: 'contract-not-approved',
      locator: 'pair-specific interaction record',
      retrievedAt: '2026-12-10'
    },
    review: { status: 'approved', reviewedAt: '2026-12-10', reviewerRole: 'clinical-pharmacist' },
    ...overrides
  };
}

const confirmed = ['MED-A', 'MED-B'];

test('interaction review generates deterministic unordered pairs for confirmed medications only', () => {
  const result = createDrugInteractionReview({
    medicationRecords: medicines,
    identityConfirmedMedicationIds: ['MED-C', 'MED-A', 'MED-B'],
    jurisdiction: 'IQ',
    populationScope: 'adult'
  });
  assert.equal(result.confirmedMedicationCount, 3);
  assert.equal(result.pairCount, 3);
  assert.deepEqual(result.pairs.map((pair) => pair.medicationRecordIds), [
    ['MED-A', 'MED-B'], ['MED-A', 'MED-C'], ['MED-B', 'MED-C']
  ]);
  assert.ok(result.pairs.every((pair) => pair.checked === false && pair.clinicalResult === null));
});

test('interaction review does not assess fewer than two confirmed medication identities', () => {
  const result = createDrugInteractionReview({
    medicationRecords: medicines,
    identityConfirmedMedicationIds: ['MED-A']
  });
  assert.equal(result.status, INTERACTION_REVIEW_STATUS.UNAVAILABLE);
  assert.equal(result.reason, 'fewer_than_two_confirmed_medication_identities');
  assert.equal(result.pairCount, 0);
  assert.equal(result.mayDeclareNoInteraction, false);
});

test('interaction evidence must match the exact unordered medication pair', () => {
  const result = createDrugInteractionReview({
    medicationRecords: medicines,
    identityConfirmedMedicationIds: ['MED-A', 'MED-B', 'MED-C'],
    interactionFacts: [pairFact()],
    jurisdiction: 'IQ',
    populationScope: 'adult',
    asOf: '2026-12-10'
  });
  const ab = result.pairs.find((pair) => pair.medicationRecordIds.join('|') === 'MED-A|MED-B');
  const ac = result.pairs.find((pair) => pair.medicationRecordIds.join('|') === 'MED-A|MED-C');
  assert.equal(ab.evidenceCount, 1);
  assert.equal(ac.evidenceCount, 0);
  assert.equal(ac.reason, 'no_pair_specific_interaction_evidence');
});

test('pair evidence order is irrelevant but pair membership is exact', () => {
  const fact = pairFact({ medicationRecordIds: ['MED-B', 'MED-A'] });
  const result = createDrugInteractionReview({
    medicationRecords: medicines,
    identityConfirmedMedicationIds: confirmed,
    interactionFacts: [fact],
    jurisdiction: 'IQ',
    populationScope: 'adult',
    asOf: '2026-12-10'
  });
  assert.equal(result.pairs[0].evidenceCount, 1);
  assert.deepEqual(result.pairs[0].medicationRecordIds, ['MED-A', 'MED-B']);
});

test('unlicensed commercial interaction evidence remains unavailable', () => {
  const result = createDrugInteractionReview({
    medicationRecords: medicines,
    identityConfirmedMedicationIds: confirmed,
    interactionFacts: [pairFact()],
    jurisdiction: 'IQ',
    populationScope: 'adult',
    asOf: '2026-12-10'
  });
  assert.equal(result.pairs[0].status, INTERACTION_REVIEW_STATUS.UNAVAILABLE);
  assert.equal(result.pairs[0].reason, 'source_not_approved_for_commercial_ingestion');
  assert.equal(result.mayDeclareNoInteraction, false);
});

test('US label metadata cannot be repurposed as an interaction source', () => {
  const fact = pairFact({
    jurisdiction: 'US',
    evidence: {
      sourceId: 'FDA-OPENFDA-SPL',
      sourceVersion: '2026-12-01',
      locator: 'SPL labeling record',
      retrievedAt: '2026-12-10'
    }
  });
  const result = createDrugInteractionReview({
    medicationRecords: medicines,
    identityConfirmedMedicationIds: confirmed,
    interactionFacts: [fact],
    jurisdiction: 'US',
    populationScope: 'adult',
    asOf: '2026-12-10'
  });
  assert.equal(result.pairs[0].status, INTERACTION_REVIEW_STATUS.UNAVAILABLE);
  assert.equal(result.pairs[0].reason, 'source_domain_not_covered');
});

test('conflicting interaction evidence is preserved as conflicting', () => {
  const result = createDrugInteractionReview({
    medicationRecords: medicines,
    identityConfirmedMedicationIds: confirmed,
    interactionFacts: [pairFact({ status: KNOWLEDGE_STATUS.CONFLICTING })],
    jurisdiction: 'IQ',
    populationScope: 'adult',
    asOf: '2026-12-10'
  });
  assert.equal(result.pairs[0].status, INTERACTION_REVIEW_STATUS.CONFLICTING);
  assert.equal(result.pairs[0].clinicalResult, null);
});

test('expired interaction evidence is preserved as expired', () => {
  const result = createDrugInteractionReview({
    medicationRecords: medicines,
    identityConfirmedMedicationIds: confirmed,
    interactionFacts: [pairFact({ status: KNOWLEDGE_STATUS.EXPIRED })],
    jurisdiction: 'IQ',
    populationScope: 'adult',
    asOf: '2026-12-10'
  });
  assert.equal(result.pairs[0].status, INTERACTION_REVIEW_STATUS.EXPIRED);
});

test('pending interaction facts require review and never become a clearance', () => {
  const result = createDrugInteractionReview({
    medicationRecords: medicines,
    identityConfirmedMedicationIds: confirmed,
    interactionFacts: [pairFact({ status: KNOWLEDGE_STATUS.PENDING_REVIEW })],
    jurisdiction: 'IQ',
    populationScope: 'adult',
    asOf: '2026-12-10'
  });
  assert.equal(result.pairs[0].status, INTERACTION_REVIEW_STATUS.NEEDS_REVIEW);
  assert.equal(result.pairs[0].checked, false);
  assert.equal(result.clinicalClearance, false);
});

test('interaction review rejects malformed pair evidence and unknown confirmation IDs', () => {
  assert.throws(() => createDrugInteractionReview({
    medicationRecords: medicines,
    identityConfirmedMedicationIds: confirmed,
    interactionFacts: [{ domain: 'interaction', medicationRecordIds: ['MED-A'] }]
  }), /exactly two IDs/);
  assert.throws(() => createDrugInteractionReview({
    medicationRecords: medicines,
    identityConfirmedMedicationIds: ['NOT-IN-RECORDS']
  }), /does not exist/);
  assert.throws(() => createDrugInteractionReview({
    medicationRecords: medicines,
    identityConfirmedMedicationIds: confirmed,
    interactionFacts: [{ domain: 'dose', medicationRecordIds: ['MED-A', 'MED-B'] }]
  }), /domain must be interaction/);
});

test('interaction review never emits a negative result, even when evidence is absent', () => {
  const result = createDrugInteractionReview({
    medicationRecords: medicines,
    identityConfirmedMedicationIds: confirmed
  });
  assert.equal(result.status, INTERACTION_REVIEW_STATUS.UNAVAILABLE);
  assert.equal(result.mayDeclareNoInteraction, false);
  assert.equal(result.clinicalClearance, false);
  assert.ok(result.pairs.every((pair) => pair.clinicalResult === null));
});

test('duplicate ingredient overlap produces a review candidate, not a clinical duplication finding', () => {
  const result = createDuplicateTherapyReview({
    medicationRecords: medicines,
    identityConfirmedMedicationIds: confirmed
  });
  assert.equal(result.status, DUPLICATE_THERAPY_STATUS.CANDIDATE_REVIEW_REQUIRED);
  assert.deepEqual(result.pairs[0].matchingIngredients, ['Amoxicillin']);
  assert.equal(result.pairs[0].clinicalConclusion, null);
  assert.equal(result.mayDeclareNoDuplicateTherapy, false);
  assert.equal(result.clinicalClearance, false);
});

test('combination products are compared ingredient by ingredient', () => {
  const result = createDuplicateTherapyReview({
    medicationRecords: [
      { id: 'SINGLE', ingredients: ['Ingredient A'] },
      { id: 'COMBO', ingredients: ['Ingredient A', 'Ingredient B'] }
    ],
    identityConfirmedMedicationIds: ['SINGLE', 'COMBO']
  });
  assert.equal(result.pairs[0].status, DUPLICATE_THERAPY_STATUS.CANDIDATE_REVIEW_REQUIRED);
  assert.deepEqual(result.pairs[0].matchingIngredients, ['Ingredient A']);
});

test('duplicate ingredient matching uses exact normalized names, not substring similarity', () => {
  const result = createDuplicateTherapyReview({
    medicationRecords: [
      { id: 'M1', ingredients: ['Amoxicillin'] },
      { id: 'M2', ingredients: ['Amox'] }
    ],
    identityConfirmedMedicationIds: ['M1', 'M2']
  });
  assert.equal(result.status, DUPLICATE_THERAPY_STATUS.NO_CANDIDATE_IN_RECORDED_INGREDIENTS);
  assert.equal(result.pairs[0].matchingIngredients.length, 0);
  assert.equal(result.mayDeclareNoDuplicateTherapy, false);
});

test('no exact ingredient match is explicitly scoped and is not a negative safety clearance', () => {
  const result = createDuplicateTherapyReview({
    medicationRecords: [
      { id: 'M1', ingredients: ['Ingredient A'] },
      { id: 'M2', ingredients: ['Ingredient B'] }
    ],
    identityConfirmedMedicationIds: ['M1', 'M2']
  });
  assert.equal(result.pairs[0].reason, 'no_exact_match_in_recorded_confirmed_ingredient_names_only');
  assert.equal(result.assessmentStatus, 'candidate-screen-only');
  assert.equal(result.clinicalConclusion, null);
  assert.equal(result.mayDeclareNoDuplicateTherapy, false);
});

test('unconfirmed medication records are excluded from duplicate screening', () => {
  const result = createDuplicateTherapyReview({
    medicationRecords: medicines,
    identityConfirmedMedicationIds: ['MED-C']
  });
  assert.equal(result.status, DUPLICATE_THERAPY_STATUS.UNAVAILABLE);
  assert.equal(result.confirmedMedicationCount, 1);
  assert.equal(result.pairCount, 0);
});

test('missing ingredient mappings remain unavailable rather than indicating no duplicate', () => {
  const result = createDuplicateTherapyReview({
    medicationRecords: [
      { id: 'M1', ingredients: ['Ingredient A'] },
      { id: 'M2', ingredients: [] }
    ],
    identityConfirmedMedicationIds: ['M1', 'M2']
  });
  assert.equal(result.status, DUPLICATE_THERAPY_STATUS.UNAVAILABLE);
  assert.equal(result.pairs[0].status, DUPLICATE_THERAPY_STATUS.UNAVAILABLE);
});

test('duplicate ingredient list is de-duplicated after normalization', () => {
  const result = createDuplicateTherapyReview({
    medicationRecords: [
      { id: 'M1', ingredients: ['Amoxicillin', ' amoxicillin '] },
      { id: 'M2', ingredients: ['AMOXICILLIN'] }
    ],
    identityConfirmedMedicationIds: ['M1', 'M2']
  });
  assert.deepEqual(result.pairs[0].matchingIngredients, ['Amoxicillin']);
});

test('duplicate review rejects malformed records and repeated identifiers', () => {
  assert.throws(() => createDuplicateTherapyReview(null), /input must be an object/);
  assert.throws(() => createDuplicateTherapyReview({ medicationRecords: {}, identityConfirmedMedicationIds: [] }), /must be an array/);
  assert.throws(() => createDuplicateTherapyReview({
    medicationRecords: [{ id: 'M1', ingredients: ['A'] }, { id: 'M1', ingredients: ['B'] }],
    identityConfirmedMedicationIds: ['M1']
  }), /Duplicate medication record ID/);
  assert.throws(() => createDuplicateTherapyReview({
    medicationRecords: [{ id: 'M1', ingredients: ['A'] }, { id: 'M2', ingredients: ['B'] }],
    identityConfirmedMedicationIds: ['M1', 'M1']
  }), /Duplicate confirmed medication ID/);
  assert.throws(() => createDuplicateTherapyReview({
    medicationRecords: [{ id: 'M1', ingredients: ['A'] }, { id: 'M2', ingredients: [2] }],
    identityConfirmedMedicationIds: ['M1', 'M2']
  }), /non-empty string/);
});


test('pair-specific interaction evidence schema requires an exact two-record pair and provenance', () => {
  const schema = JSON.parse(readFileSync(new URL('../tgcloud/lib/medical-knowledge/interaction-evidence.schema.json', import.meta.url), 'utf8'));
  assert.equal(schema.properties.domain.const, 'interaction');
  assert.equal(schema.properties.medicationRecordIds.minItems, 2);
  assert.equal(schema.properties.medicationRecordIds.maxItems, 2);
  assert.equal(schema.properties.medicationRecordIds.uniqueItems, true);
  assert.ok(schema.required.includes('evidence'));
  assert.ok(schema.required.includes('review'));
  assert.equal(schema.properties.additionalProperties, undefined);
  assert.equal(schema.additionalProperties, false);
});


test('a detected ingredient-overlap candidate is not hidden by incomplete mapping on another pair', () => {
  const result = createDuplicateTherapyReview({
    medicationRecords: [
      { id: 'M1', ingredients: ['Ingredient A'] },
      { id: 'M2', ingredients: ['Ingredient A'] },
      { id: 'M3', ingredients: [] }
    ],
    identityConfirmedMedicationIds: ['M1', 'M2', 'M3']
  });
  assert.equal(result.status, DUPLICATE_THERAPY_STATUS.CANDIDATE_REVIEW_REQUIRED);
  assert.equal(result.candidatePairCount, 1);
  assert.ok(result.unavailablePairCount > 0);
  assert.equal(result.coverageStatus, 'partial-or-unavailable-ingredient-mapping');
  assert.equal(result.mayDeclareNoDuplicateTherapy, false);
});


test('insufficient confirmed medicines are not reported as completed pair coverage', () => {
  const interaction = createDrugInteractionReview({
    medicationRecords: medicines,
    identityConfirmedMedicationIds: ['MED-A']
  });
  const duplicate = createDuplicateTherapyReview({
    medicationRecords: medicines,
    identityConfirmedMedicationIds: ['MED-A']
  });
  assert.equal(interaction.coverageStatus, 'insufficient-confirmed-medications');
  assert.equal(duplicate.coverageStatus, 'insufficient-confirmed-medications');
});
