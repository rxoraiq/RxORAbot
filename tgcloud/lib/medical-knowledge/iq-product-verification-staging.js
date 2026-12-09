import {
  createIqProductVerificationCandidate,
  IQ_PRODUCT_VERIFICATION_OUTCOME,
  IQ_PRODUCT_VERIFICATION_VERSION
} from './iq-product-verification.js';

export const IQ_PRODUCT_VERIFICATION_STAGING_VERSION = '3.8.0-review-packet';

const OUTCOME_VALUES = new Set(Object.values(IQ_PRODUCT_VERIFICATION_OUTCOME));
const TOP_LEVEL_CANDIDATE_KEYS = new Set([
  'schemaVersion', 'candidateId', 'sourceId', 'sourceUseStatus',
  'verificationOutcome', 'marketMatchStatus', 'product', 'priceObservation',
  'evidence', 'reviewStatus', 'candidateOnly', 'catalogImportAllowed',
  'publicDisplayAllowed', 'clinicalStatus', 'clinicalUseEligible',
  'writesPerformed', 'limitations'
]);

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function requireText(value, label, max = 120) {
  if (typeof value !== 'string' || value.trim() === '' || value.trim().length > max) {
    throw new TypeError(`${label} must be a non-empty string (maximum ${max} characters).`);
  }
  return value.trim();
}

function rejectUnknownKeys(value, allowed, label) {
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) throw new TypeError(`${label}.${key} is not an allowed field.`);
  }
}

function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (isObject(value)) {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function rebuildCandidate(candidate, index) {
  if (!isObject(candidate)) throw new TypeError(`candidates[${index}] must be an object.`);
  rejectUnknownKeys(candidate, TOP_LEVEL_CANDIDATE_KEYS, `candidates[${index}]`);

  if (candidate.schemaVersion !== IQ_PRODUCT_VERIFICATION_VERSION) {
    throw new TypeError(`candidates[${index}].schemaVersion is unsupported.`);
  }
  if (candidate.sourceId !== 'IQ-GUDEA' || candidate.sourceUseStatus !== 'terms-review-required') {
    throw new TypeError(`candidates[${index}] must retain the IQ-GUDEA source and terms-review gate.`);
  }
  if (!OUTCOME_VALUES.has(candidate.verificationOutcome)) {
    throw new TypeError(`candidates[${index}].verificationOutcome is unsupported.`);
  }

  const requiredFlags = {
    reviewStatus: 'pending-human-review',
    candidateOnly: true,
    catalogImportAllowed: false,
    publicDisplayAllowed: false,
    clinicalStatus: 'unavailable',
    clinicalUseEligible: false,
    writesPerformed: false
  };
  for (const [field, expected] of Object.entries(requiredFlags)) {
    if (candidate[field] !== expected) {
      throw new TypeError(`candidates[${index}].${field} violates the Phase 3.7.0 review-only contract.`);
    }
  }

  if (!Array.isArray(candidate.limitations) || candidate.limitations.length < 3
      || candidate.limitations.some((item) => typeof item !== 'string' || item.trim() === '')) {
    throw new TypeError(`candidates[${index}].limitations must retain the source and safety limitations.`);
  }
  if (!isObject(candidate.evidence)) throw new TypeError(`candidates[${index}].evidence must be an object.`);
  rejectUnknownKeys(candidate.evidence, new Set(['sourceLocator', 'observedAt', 'verificationMethod', 'artifactSha256', 'qrPayloadSha256', 'reviewerRole']), `candidates[${index}].evidence`);

  const input = {
    candidateId: requireText(candidate.candidateId, `candidates[${index}].candidateId`),
    verificationOutcome: candidate.verificationOutcome,
    evidence: {
      sourceLocator: candidate.evidence.sourceLocator,
      observedAt: candidate.evidence.observedAt,
      verificationMethod: candidate.evidence.verificationMethod,
      artifactSha256: candidate.evidence.artifactSha256,
      qrPayloadSha256: candidate.evidence.qrPayloadSha256,
      reviewerRole: candidate.evidence.reviewerRole
    }
  };

  if (candidate.verificationOutcome === IQ_PRODUCT_VERIFICATION_OUTCOME.FOUND) {
    if (!isObject(candidate.product)) throw new TypeError(`candidates[${index}].product is required for a found result.`);
    rejectUnknownKeys(candidate.product, new Set(['productName', 'genericName', 'activeIngredients', 'brandName', 'strength', 'dosageForm', 'manufacturer', 'registrationNumber', 'packSize']), `candidates[${index}].product`);
    input.product = {
      productName: candidate.product.productName,
      genericName: candidate.product.genericName,
      activeIngredients: candidate.product.activeIngredients,
      brandName: candidate.product.brandName,
      strength: candidate.product.strength,
      dosageForm: candidate.product.dosageForm,
      manufacturer: candidate.product.manufacturer,
      registrationNumber: candidate.product.registrationNumber,
      packSize: candidate.product.packSize
    };
    if (candidate.priceObservation != null) {
      if (!isObject(candidate.priceObservation)) throw new TypeError(`candidates[${index}].priceObservation must be an object.`);
      rejectUnknownKeys(candidate.priceObservation, new Set(['amount', 'currency', 'priceKind', 'packBasis', 'displayAllowed']), `candidates[${index}].priceObservation`);
      if (candidate.priceObservation.priceKind !== 'official-patient-price' || candidate.priceObservation.displayAllowed !== false) {
        throw new TypeError(`candidates[${index}].priceObservation violates the Phase 3.7.0 price-review contract.`);
      }
      input.priceObservation = {
        amount: candidate.priceObservation.amount,
        currency: candidate.priceObservation.currency,
        packBasis: candidate.priceObservation.packBasis
      };
    }
  } else if (candidate.product != null || candidate.priceObservation != null) {
    throw new TypeError(`candidates[${index}] non-found outcomes cannot contain product or price facts.`);
  }

  // Re-run the Phase 3.7.0 validator. Never trust serialized flags or facts.
  return createIqProductVerificationCandidate(input);
}

/**
 * Build a deterministic, offline review packet from Phase 3.7.0 GUDEA
 * observations. Identical repeated candidate IDs collapse; conflicting payloads
 * with the same ID are quarantined. No catalogue, database or network writes occur.
 */
export function createIqProductVerificationStagingBatch(input = {}) {
  if (!isObject(input)) throw new TypeError('input must be an object.');
  rejectUnknownKeys(input, new Set(['batchId', 'candidates']), 'input');
  const batchId = requireText(input.batchId, 'batchId');
  if (!Array.isArray(input.candidates) || input.candidates.length === 0 || input.candidates.length > 500) {
    throw new TypeError('candidates must contain between 1 and 500 candidate records.');
  }

  const normalized = [];
  const rejectedRecords = [];
  input.candidates.forEach((candidate, index) => {
    try {
      normalized.push({ index, candidate: rebuildCandidate(candidate, index) });
    } catch (error) {
      rejectedRecords.push({ index, candidateId: isObject(candidate) && typeof candidate.candidateId === 'string' ? candidate.candidateId : null, reason: error.message });
    }
  });

  const byId = new Map();
  for (const item of normalized) {
    const id = item.candidate.candidateId;
    if (!byId.has(id)) byId.set(id, []);
    byId.get(id).push(item);
  }

  const records = [];
  const identicalDuplicateCandidateIds = [];
  const conflictingCandidateIds = [];
  for (const [candidateId, items] of byId.entries()) {
    const canonical = items.map((item) => stableJson(item.candidate));
    const uniquePayloads = new Set(canonical);
    if (uniquePayloads.size > 1) {
      conflictingCandidateIds.push(candidateId);
      for (const item of items) {
        rejectedRecords.push({ index: item.index, candidateId, reason: 'candidate_id_has_conflicting_payloads; all entries with this ID are quarantined' });
      }
      continue;
    }
    records.push(items[0].candidate);
    if (items.length > 1) identicalDuplicateCandidateIds.push(candidateId);
  }

  records.sort((a, b) => a.candidateId.localeCompare(b.candidateId));
  rejectedRecords.sort((a, b) => a.index - b.index);
  identicalDuplicateCandidateIds.sort();
  conflictingCandidateIds.sort();

  const foundCount = records.filter((item) => item.verificationOutcome === IQ_PRODUCT_VERIFICATION_OUTCOME.FOUND).length;
  const notFoundCount = records.filter((item) => item.verificationOutcome === IQ_PRODUCT_VERIFICATION_OUTCOME.NOT_FOUND).length;
  const inconclusiveCount = records.filter((item) => item.verificationOutcome === IQ_PRODUCT_VERIFICATION_OUTCOME.INCONCLUSIVE).length;
  const hasIssues = rejectedRecords.length > 0 || conflictingCandidateIds.length > 0 || identicalDuplicateCandidateIds.length > 0;

  return Object.freeze({
    schemaVersion: IQ_PRODUCT_VERIFICATION_STAGING_VERSION,
    batchId,
    sourceId: 'IQ-GUDEA',
    jurisdiction: 'IQ',
    reviewStatus: 'pending-human-review',
    batchStatus: hasIssues ? 'needs-review' : 'ready-for-review',
    summary: Object.freeze({
      received: input.candidates.length,
      stagedForReview: records.length,
      found: foundCount,
      notFoundLookupOnly: notFoundCount,
      inconclusive: inconclusiveCount,
      identicalDuplicatesCollapsed: identicalDuplicateCandidateIds.length,
      conflictingCandidateIds: conflictingCandidateIds.length,
      rejected: rejectedRecords.length
    }),
    records: Object.freeze(records),
    identicalDuplicateCandidateIds: Object.freeze(identicalDuplicateCandidateIds),
    conflictingCandidateIds: Object.freeze(conflictingCandidateIds),
    rejectedRecords: Object.freeze(rejectedRecords),
    approvedForCatalogImport: false,
    catalogWritesPerformed: false,
    publicDisplayAllowed: false,
    clinicalActivationAllowed: false,
    networkRequestsPerformed: false,
    limitations: Object.freeze([
      'This file is an offline review packet, not a canonical medicine or product catalogue.',
      'Exact duplicate candidate IDs are collapsed; conflicting payloads under one ID are quarantined.',
      'No fuzzy matching, ingredient equivalence, registration-status conclusion, or clinical inference is performed.',
      'GUDEA reuse, caching, redistribution, and automated access remain subject to written permission.',
      'Human review is required before any later promotion workflow can be considered.'
    ])
  });
}
