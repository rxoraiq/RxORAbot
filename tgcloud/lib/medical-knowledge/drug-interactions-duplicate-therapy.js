import {
  KNOWLEDGE_STATUS,
  evaluateEvidenceForClinicalUse,
  normalizeMedicationQuery
} from './contracts.js';

export const DRUG_INTERACTIONS_DUPLICATE_VERSION = '3.5.2-review-foundation';

export const INTERACTION_REVIEW_STATUS = Object.freeze({
  UNAVAILABLE: 'unavailable',
  NEEDS_REVIEW: 'needs-review',
  CONFLICTING: 'conflicting',
  EXPIRED: 'expired',
  EVIDENCE_READY_NOT_ASSESSED: 'evidence-ready-not-assessed'
});

export const DUPLICATE_THERAPY_STATUS = Object.freeze({
  UNAVAILABLE: 'unavailable',
  CANDIDATE_REVIEW_REQUIRED: 'candidate-review-required',
  NO_CANDIDATE_IN_RECORDED_INGREDIENTS: 'no-candidate-found-in-recorded-ingredients'
});

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function requireArray(value, label) {
  if (!Array.isArray(value)) throw new TypeError(`${label} must be an array.`);
  return value;
}

function requireText(value, label) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`${label} must be a non-empty string.`);
  }
  return value.trim();
}

function validateAsOf(value) {
  if (value === undefined || value === null) return null;
  const text = requireText(value, 'asOf');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new TypeError('asOf must use YYYY-MM-DD.');
  const parsed = new Date(`${text}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== text) {
    throw new TypeError('asOf must be a valid calendar date.');
  }
  return text;
}

function prepareConfirmedRecords(input) {
  if (!isRecord(input)) throw new TypeError('Review input must be an object.');
  const records = requireArray(input.medicationRecords ?? [], 'medicationRecords');
  const confirmedInput = requireArray(input.identityConfirmedMedicationIds ?? [], 'identityConfirmedMedicationIds');
  const byId = new Map();

  for (const [index, medication] of records.entries()) {
    if (!isRecord(medication)) throw new TypeError(`medicationRecords[${index}] must be an object.`);
    const id = requireText(medication.id, `medicationRecords[${index}].id`);
    if (byId.has(id)) throw new TypeError(`Duplicate medication record ID: ${id}.`);
    byId.set(id, medication);
  }

  const confirmedIds = new Set();
  for (const [index, value] of confirmedInput.entries()) {
    const id = requireText(value, `identityConfirmedMedicationIds[${index}]`);
    if (confirmedIds.has(id)) throw new TypeError(`Duplicate confirmed medication ID: ${id}.`);
    if (!byId.has(id)) throw new TypeError(`Confirmed medication ID does not exist in medicationRecords: ${id}.`);
    confirmedIds.add(id);
  }

  return [...confirmedIds].sort().map((id) => byId.get(id));
}

function buildPairs(records) {
  const pairs = [];
  for (let left = 0; left < records.length; left += 1) {
    for (let right = left + 1; right < records.length; right += 1) {
      const ids = [records[left].id, records[right].id].sort();
      pairs.push({ medicationRecordIds: ids, pairKey: ids.map(encodeURIComponent).join('::') });
    }
  }
  return pairs;
}

function summarizePairEvidence(evaluations) {
  if (evaluations.some((item) => item.status === KNOWLEDGE_STATUS.CONFLICTING)) {
    return { status: INTERACTION_REVIEW_STATUS.CONFLICTING, reason: 'conflicting_pair_evidence_present' };
  }
  if (evaluations.some((item) => item.status === KNOWLEDGE_STATUS.EXPIRED)) {
    return { status: INTERACTION_REVIEW_STATUS.EXPIRED, reason: 'expired_pair_evidence_present' };
  }
  if (evaluations.some((item) => item.status === KNOWLEDGE_STATUS.NEEDS_REVIEW || item.status === KNOWLEDGE_STATUS.PENDING_REVIEW)) {
    return { status: INTERACTION_REVIEW_STATUS.NEEDS_REVIEW, reason: 'pair_evidence_requires_clinical_review' };
  }
  if (evaluations.some((item) => item.eligible === true)) {
    return {
      status: INTERACTION_REVIEW_STATUS.EVIDENCE_READY_NOT_ASSESSED,
      reason: 'pair_evidence_gate_passed_but_interaction_assessment_is_not_implemented'
    };
  }
  return {
    status: INTERACTION_REVIEW_STATUS.UNAVAILABLE,
    reason: evaluations[0]?.reason || 'no_eligible_pair_evidence'
  };
}

/**
 * Reviews only evidence explicitly linked to an exact pair of confirmed
 * medication-record IDs. This function does not calculate interaction risk,
 * severity, management, or a negative/clear interaction result.
 *
 * identityConfirmedMedicationIds MUST be produced by trusted server-side
 * identity resolution; never accept this list directly from a Mini App client.
 */
export function createDrugInteractionReview(input = {}) {
  if (!isRecord(input)) throw new TypeError('Interaction review input must be an object.');
  const confirmedRecords = prepareConfirmedRecords(input);
  const jurisdiction = requireText(input.jurisdiction ?? 'IQ', 'jurisdiction');
  const populationScope = requireText(input.populationScope ?? 'unknown', 'populationScope');
  const asOf = validateAsOf(input.asOf);
  const interactionFacts = requireArray(input.interactionFacts ?? [], 'interactionFacts');

  for (const [index, fact] of interactionFacts.entries()) {
    if (!isRecord(fact)) throw new TypeError(`interactionFacts[${index}] must be an object.`);
    if (fact.domain !== 'interaction') throw new TypeError(`interactionFacts[${index}].domain must be interaction.`);
    const ids = requireArray(fact.medicationRecordIds, `interactionFacts[${index}].medicationRecordIds`);
    if (ids.length !== 2) throw new TypeError(`interactionFacts[${index}].medicationRecordIds must contain exactly two IDs.`);
    const normalizedIds = ids.map((id, idIndex) => requireText(id, `interactionFacts[${index}].medicationRecordIds[${idIndex}]`));
    if (new Set(normalizedIds).size !== 2) throw new TypeError(`interactionFacts[${index}].medicationRecordIds must identify two different medications.`);
  }

  const confirmedIds = new Set(confirmedRecords.map((record) => record.id));
  const pairs = buildPairs(confirmedRecords);
  const pairResults = pairs.map((pair) => {
    const matchingFacts = interactionFacts.filter((fact) => {
      const factIds = [...fact.medicationRecordIds].sort();
      return factIds[0] === pair.medicationRecordIds[0]
        && factIds[1] === pair.medicationRecordIds[1]
        && factIds.every((id) => confirmedIds.has(id));
    });

    const evaluations = matchingFacts.map((fact) => evaluateEvidenceForClinicalUse(fact, {
      jurisdictions: [jurisdiction],
      populationScope,
      asOf
    }));
    const summary = matchingFacts.length === 0
      ? { status: INTERACTION_REVIEW_STATUS.UNAVAILABLE, reason: 'no_pair_specific_interaction_evidence' }
      : summarizePairEvidence(evaluations);

    return Object.freeze({
      pairKey: pair.pairKey,
      medicationRecordIds: Object.freeze([...pair.medicationRecordIds]),
      status: summary.status,
      reason: summary.reason,
      evidenceCount: matchingFacts.length,
      eligibleEvidenceCount: evaluations.filter((item) => item.eligible === true).length,
      checked: false,
      clinicalResult: null,
      mayDeclareNoInteraction: false,
      requiresProfessionalReview: true
    });
  });

  const hasConflict = pairResults.some((pair) => pair.status === INTERACTION_REVIEW_STATUS.CONFLICTING);
  const hasExpired = pairResults.some((pair) => pair.status === INTERACTION_REVIEW_STATUS.EXPIRED);
  const hasReview = pairResults.some((pair) => pair.status === INTERACTION_REVIEW_STATUS.NEEDS_REVIEW);
  const hasEvidence = pairResults.some((pair) => pair.status === INTERACTION_REVIEW_STATUS.EVIDENCE_READY_NOT_ASSESSED);
  const unavailablePairCount = pairResults.filter((pair) => pair.status === INTERACTION_REVIEW_STATUS.UNAVAILABLE).length;
  const overallStatus = confirmedRecords.length < 2
    ? INTERACTION_REVIEW_STATUS.UNAVAILABLE
    : hasConflict
      ? INTERACTION_REVIEW_STATUS.CONFLICTING
      : hasExpired
        ? INTERACTION_REVIEW_STATUS.EXPIRED
        : hasReview
          ? INTERACTION_REVIEW_STATUS.NEEDS_REVIEW
          : hasEvidence
            ? INTERACTION_REVIEW_STATUS.EVIDENCE_READY_NOT_ASSESSED
            : INTERACTION_REVIEW_STATUS.UNAVAILABLE;

  return Object.freeze({
    version: DRUG_INTERACTIONS_DUPLICATE_VERSION,
    assessmentStatus: 'not-performed',
    status: overallStatus,
    reason: confirmedRecords.length < 2 ? 'fewer_than_two_confirmed_medication_identities' : null,
    jurisdiction,
    populationScope,
    confirmedMedicationCount: confirmedRecords.length,
    pairCount: pairResults.length,
    unavailablePairCount,
    coverageStatus: confirmedRecords.length < 2
      ? 'insufficient-confirmed-medications'
      : unavailablePairCount > 0 ? 'missing-pair-specific-evidence' : 'pair-evidence-present-or-reviewed',
    pairs: Object.freeze(pairResults),
    clinicalClearance: false,
    mayDeclareNoInteraction: false,
    requiresProfessionalReview: true
  });
}

function getIngredientMap(medication, index) {
  const ingredients = requireArray(medication.ingredients, `medicationRecords[${index}].ingredients`);
  const normalized = new Map();
  for (const [ingredientIndex, ingredient] of ingredients.entries()) {
    const label = requireText(ingredient, `medicationRecords[${index}].ingredients[${ingredientIndex}]`);
    const key = normalizeMedicationQuery(label);
    if (key && !normalized.has(key)) normalized.set(key, label);
  }
  return normalized;
}

/**
 * Compares exact normalized active-ingredient names in identity-confirmed
 * records. A match is only a duplicate-therapy REVIEW CANDIDATE. It is not a
 * finding of therapeutic duplication, an error, or a recommendation to stop
 * or change a medicine. No match is not a clinical clearance.
 */
export function createDuplicateTherapyReview(input = {}) {
  if (!isRecord(input)) throw new TypeError('Duplicate therapy review input must be an object.');
  const confirmedRecords = prepareConfirmedRecords(input);
  const ingredientMaps = new Map();
  for (const [index, medication] of confirmedRecords.entries()) {
    ingredientMaps.set(medication.id, getIngredientMap(medication, index));
  }

  const pairs = buildPairs(confirmedRecords);
  const pairResults = pairs.map((pair) => {
    const left = ingredientMaps.get(pair.medicationRecordIds[0]);
    const right = ingredientMaps.get(pair.medicationRecordIds[1]);
    if (!left || !right || left.size === 0 || right.size === 0) {
      return Object.freeze({
        pairKey: pair.pairKey,
        medicationRecordIds: Object.freeze([...pair.medicationRecordIds]),
        status: DUPLICATE_THERAPY_STATUS.UNAVAILABLE,
        reason: 'one_or_more_confirmed_records_have_no_usable_ingredient_names',
        matchingIngredients: Object.freeze([]),
        checked: false,
        clinicalConclusion: null,
        mayDeclareNoDuplicateTherapy: false,
        requiresProfessionalReview: true
      });
    }

    const matches = [...left.keys()].filter((key) => right.has(key)).sort();
    const labels = matches.map((key) => left.get(key));
    return Object.freeze({
      pairKey: pair.pairKey,
      medicationRecordIds: Object.freeze([...pair.medicationRecordIds]),
      status: matches.length > 0
        ? DUPLICATE_THERAPY_STATUS.CANDIDATE_REVIEW_REQUIRED
        : DUPLICATE_THERAPY_STATUS.NO_CANDIDATE_IN_RECORDED_INGREDIENTS,
      reason: matches.length > 0
        ? 'exact_recorded_ingredient_overlap_requires_professional_review'
        : 'no_exact_match_in_recorded_confirmed_ingredient_names_only',
      matchingIngredients: Object.freeze(labels),
      checked: false,
      clinicalConclusion: null,
      mayDeclareNoDuplicateTherapy: false,
      requiresProfessionalReview: true
    });
  });

  const hasCandidate = pairResults.some((pair) => pair.status === DUPLICATE_THERAPY_STATUS.CANDIDATE_REVIEW_REQUIRED);
  const hasUnavailable = pairResults.some((pair) => pair.status === DUPLICATE_THERAPY_STATUS.UNAVAILABLE);
  const overallStatus = confirmedRecords.length < 2
    ? DUPLICATE_THERAPY_STATUS.UNAVAILABLE
    : hasCandidate
      ? DUPLICATE_THERAPY_STATUS.CANDIDATE_REVIEW_REQUIRED
      : hasUnavailable
        ? DUPLICATE_THERAPY_STATUS.UNAVAILABLE
        : DUPLICATE_THERAPY_STATUS.NO_CANDIDATE_IN_RECORDED_INGREDIENTS;

  return Object.freeze({
    version: DRUG_INTERACTIONS_DUPLICATE_VERSION,
    assessmentStatus: 'candidate-screen-only',
    status: overallStatus,
    reason: confirmedRecords.length < 2 ? 'fewer_than_two_confirmed_medication_identities' : null,
    scope: 'exact-normalized-ingredient-name-comparison',
    confirmedMedicationCount: confirmedRecords.length,
    pairCount: pairResults.length,
    candidatePairCount: pairResults.filter((pair) => pair.status === DUPLICATE_THERAPY_STATUS.CANDIDATE_REVIEW_REQUIRED).length,
    unavailablePairCount: pairResults.filter((pair) => pair.status === DUPLICATE_THERAPY_STATUS.UNAVAILABLE).length,
    coverageStatus: confirmedRecords.length < 2
      ? 'insufficient-confirmed-medications'
      : hasUnavailable ? 'partial-or-unavailable-ingredient-mapping' : 'recorded-ingredient-names-compared',
    pairs: Object.freeze(pairResults),
    clinicalConclusion: null,
    clinicalClearance: false,
    mayDeclareNoDuplicateTherapy: false,
    requiresProfessionalReview: true
  });
}
