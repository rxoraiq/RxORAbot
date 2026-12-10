import {
  createIqProductVerificationCandidate,
  IQ_PRODUCT_VERIFICATION_OUTCOME,
  IQ_PRODUCT_VERIFICATION_VERSION
} from './iq-product-verification.js';
import { IQ_PRODUCT_VERIFICATION_STAGING_VERSION } from './iq-product-verification-staging.js';

export const IQ_PRODUCT_VERIFICATION_REVIEW_VERSION = '3.9.0-human-review-audit';

export const IQ_PRODUCT_VERIFICATION_REVIEW_DECISION = Object.freeze({
  OBSERVATION_CONFIRMED: 'observation-confirmed',
  OBSERVATION_REJECTED: 'observation-rejected',
  FOLLOW_UP_REQUIRED: 'follow-up-required'
});

const DECISIONS = new Set(Object.values(IQ_PRODUCT_VERIFICATION_REVIEW_DECISION));
const PACKET_KEYS = new Set([
  'schemaVersion', 'batchId', 'sourceId', 'jurisdiction', 'reviewStatus', 'batchStatus',
  'summary', 'records', 'identicalDuplicateCandidateIds', 'conflictingCandidateIds',
  'rejectedRecords', 'approvedForCatalogImport', 'catalogWritesPerformed',
  'publicDisplayAllowed', 'clinicalActivationAllowed', 'networkRequestsPerformed', 'limitations'
]);
const CANDIDATE_KEYS = new Set([
  'schemaVersion', 'candidateId', 'sourceId', 'sourceUseStatus', 'verificationOutcome',
  'marketMatchStatus', 'product', 'priceObservation', 'evidence', 'reviewStatus',
  'candidateOnly', 'catalogImportAllowed', 'publicDisplayAllowed', 'clinicalStatus',
  'clinicalUseEligible', 'writesPerformed', 'limitations'
]);
const EVIDENCE_KEYS = new Set([
  'sourceLocator', 'observedAt', 'verificationMethod', 'artifactSha256', 'qrPayloadSha256', 'reviewerRole'
]);
const PRODUCT_KEYS = new Set([
  'productName', 'genericName', 'activeIngredients', 'brandName', 'strength',
  'dosageForm', 'manufacturer', 'registrationNumber', 'packSize'
]);
const PRICE_KEYS = new Set(['amount', 'currency', 'priceKind', 'packBasis', 'displayAllowed']);
const DECISION_KEYS = new Set(['candidateId', 'decision', 'reviewRecordId', 'reviewerRole', 'reviewedAt', 'reason']);
const SUMMARY_KEYS = new Set([
  'received', 'stagedForReview', 'found', 'notFoundLookupOnly', 'inconclusive',
  'identicalDuplicatesCollapsed', 'conflictingCandidateIds', 'rejected'
]);

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function requireText(value, label, max = 500, min = 1) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) {
    throw new TypeError(`${label} must be a non-empty string (${min}-${max} characters).`);
  }
  return value.trim();
}

function rejectUnknownKeys(value, allowed, label) {
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) throw new TypeError(`${label}.${key} is not an allowed field.`);
  }
}

function requireCount(value, label) {
  if (!Number.isSafeInteger(value) || value < 0) throw new TypeError(`${label} must be a non-negative integer.`);
  return value;
}

function validateReviewTimestamp(value, label) {
  const text = requireText(value, label, 40);
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|([+-])(\d{2}):(\d{2}))$/.exec(text);
  if (!match) throw new TypeError(`${label} must be an offset-aware ISO timestamp.`);
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, , , offsetHourText, offsetMinuteText] = match;
  const year = Number(yearText), month = Number(monthText), day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day
      || Number(hourText) > 23 || Number(minuteText) > 59 || Number(secondText) > 59
      || (offsetHourText && (Number(offsetHourText) > 23 || Number(offsetMinuteText) > 59))) {
    throw new TypeError(`${label} must be a valid timestamp.`);
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) throw new TypeError(`${label} must be a valid timestamp.`);
  return text;
}

function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (isObject(value)) {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function rebuildCandidate(candidate, index) {
  const label = `records[${index}]`;
  if (!isObject(candidate)) throw new TypeError(`${label} must be an object.`);
  rejectUnknownKeys(candidate, CANDIDATE_KEYS, label);
  if (candidate.schemaVersion !== IQ_PRODUCT_VERIFICATION_VERSION) {
    throw new TypeError(`${label}.schemaVersion is unsupported.`);
  }
  if (candidate.sourceId !== 'IQ-GUDEA' || candidate.sourceUseStatus !== 'terms-review-required') {
    throw new TypeError(`${label} must retain the IQ-GUDEA source and terms-review gate.`);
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
    if (candidate[field] !== expected) throw new TypeError(`${label}.${field} violates the Phase 3.7.0 review-only contract.`);
  }
  if (!Array.isArray(candidate.limitations) || candidate.limitations.length < 3
      || candidate.limitations.some((item) => typeof item !== 'string' || item.trim() === '')) {
    throw new TypeError(`${label}.limitations must retain source and safety limitations.`);
  }
  if (!isObject(candidate.evidence)) throw new TypeError(`${label}.evidence must be an object.`);
  rejectUnknownKeys(candidate.evidence, EVIDENCE_KEYS, `${label}.evidence`);

  const normalizedInput = {
    candidateId: requireText(candidate.candidateId, `${label}.candidateId`, 120),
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
    if (!isObject(candidate.product)) throw new TypeError(`${label}.product is required for a found observation.`);
    rejectUnknownKeys(candidate.product, PRODUCT_KEYS, `${label}.product`);
    normalizedInput.product = {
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
      if (!isObject(candidate.priceObservation)) throw new TypeError(`${label}.priceObservation must be an object.`);
      rejectUnknownKeys(candidate.priceObservation, PRICE_KEYS, `${label}.priceObservation`);
      if (candidate.priceObservation.priceKind !== 'official-patient-price'
          || candidate.priceObservation.displayAllowed !== false) {
        throw new TypeError(`${label}.priceObservation violates the review-only price contract.`);
      }
      normalizedInput.priceObservation = {
        amount: candidate.priceObservation.amount,
        currency: candidate.priceObservation.currency,
        packBasis: candidate.priceObservation.packBasis
      };
    }
  } else if (candidate.product != null || candidate.priceObservation != null) {
    throw new TypeError(`${label} non-found outcomes cannot contain product or price facts.`);
  }

  const normalized = createIqProductVerificationCandidate(normalizedInput);
  if (stableJson(candidate) !== stableJson(normalized)) {
    throw new TypeError(`${label} is not a canonical Phase 3.7.0 candidate; rebuild the Phase 3.8.0 packet.`);
  }
  return normalized;
}

function validateStagingPacket(packet) {
  if (!isObject(packet)) throw new TypeError('stagingPacket must be an object.');
  rejectUnknownKeys(packet, PACKET_KEYS, 'stagingPacket');
  if (packet.schemaVersion !== IQ_PRODUCT_VERIFICATION_STAGING_VERSION) throw new TypeError('stagingPacket schemaVersion is unsupported.');
  if (packet.sourceId !== 'IQ-GUDEA' || packet.jurisdiction !== 'IQ') throw new TypeError('stagingPacket must retain IQ-GUDEA / IQ scope.');
  if (packet.reviewStatus !== 'pending-human-review') throw new TypeError('stagingPacket reviewStatus is invalid.');
  const batchId = requireText(packet.batchId, 'stagingPacket.batchId', 120);
  const requiredFlags = {
    approvedForCatalogImport: false,
    catalogWritesPerformed: false,
    publicDisplayAllowed: false,
    clinicalActivationAllowed: false,
    networkRequestsPerformed: false
  };
  for (const [field, expected] of Object.entries(requiredFlags)) {
    if (packet[field] !== expected) throw new TypeError(`stagingPacket.${field} violates the Phase 3.8.0 safety contract.`);
  }
  if (!Array.isArray(packet.records) || packet.records.length < 1 || packet.records.length > 500) {
    throw new TypeError('stagingPacket.records must contain between 1 and 500 candidates.');
  }
  if (!isObject(packet.summary)) throw new TypeError('stagingPacket.summary must be an object.');
  rejectUnknownKeys(packet.summary, SUMMARY_KEYS, 'stagingPacket.summary');
  const summary = Object.fromEntries([...SUMMARY_KEYS].map((key) => [key, requireCount(packet.summary[key], `stagingPacket.summary.${key}`)]));
  if (summary.stagedForReview !== packet.records.length) throw new TypeError('stagingPacket summary does not match its records.');
  if (summary.rejected !== (Array.isArray(packet.rejectedRecords) ? packet.rejectedRecords.length : -1)) {
    throw new TypeError('stagingPacket rejected-record count is inconsistent.');
  }
  if (summary.conflictingCandidateIds !== (Array.isArray(packet.conflictingCandidateIds) ? packet.conflictingCandidateIds.length : -1)) {
    throw new TypeError('stagingPacket conflict count is inconsistent.');
  }
  if (summary.identicalDuplicatesCollapsed !== (Array.isArray(packet.identicalDuplicateCandidateIds) ? packet.identicalDuplicateCandidateIds.length : -1)) {
    throw new TypeError('stagingPacket duplicate count is inconsistent.');
  }
  if (summary.found + summary.notFoundLookupOnly + summary.inconclusive !== packet.records.length) {
    throw new TypeError('stagingPacket outcome counts do not match its records.');
  }
  if (summary.received < summary.stagedForReview + summary.rejected + summary.identicalDuplicatesCollapsed) {
    throw new TypeError('stagingPacket received count is inconsistent.');
  }

  for (const field of ['identicalDuplicateCandidateIds', 'conflictingCandidateIds']) {
    if (!Array.isArray(packet[field]) || packet[field].length > 500) throw new TypeError(`stagingPacket.${field} must be a bounded array.`);
    const values = packet[field].map((value, index) => requireText(value, `stagingPacket.${field}[${index}]`, 120));
    if (new Set(values).size !== values.length) throw new TypeError(`stagingPacket.${field} contains duplicate IDs.`);
  }
  if (!Array.isArray(packet.rejectedRecords) || packet.rejectedRecords.length > 1000) {
    throw new TypeError('stagingPacket.rejectedRecords must be a bounded array.');
  }
  packet.rejectedRecords.forEach((item, index) => {
    if (!isObject(item)) throw new TypeError(`stagingPacket.rejectedRecords[${index}] must be an object.`);
    rejectUnknownKeys(item, new Set(['index', 'candidateId', 'reason']), `stagingPacket.rejectedRecords[${index}]`);
    requireCount(item.index, `stagingPacket.rejectedRecords[${index}].index`);
    if (item.candidateId != null) requireText(item.candidateId, `stagingPacket.rejectedRecords[${index}].candidateId`, 120);
    requireText(item.reason, `stagingPacket.rejectedRecords[${index}].reason`, 500);
  });
  if (!Array.isArray(packet.limitations) || packet.limitations.length < 5
      || packet.limitations.some((item) => typeof item !== 'string' || item.trim() === '')) {
    throw new TypeError('stagingPacket.limitations must retain the Phase 3.8.0 limitations.');
  }
  const hasIssues = packet.rejectedRecords.length > 0
    || packet.conflictingCandidateIds.length > 0
    || packet.identicalDuplicateCandidateIds.length > 0;
  const expectedStatus = hasIssues ? 'needs-review' : 'ready-for-review';
  if (packet.batchStatus !== expectedStatus) throw new TypeError('stagingPacket.batchStatus is inconsistent with its review issues.');

  const records = packet.records.map(rebuildCandidate);
  const ids = records.map((record) => record.candidateId);
  if (new Set(ids).size !== ids.length) throw new TypeError('stagingPacket contains duplicate staged candidate IDs.');
  const found = records.filter((record) => record.verificationOutcome === IQ_PRODUCT_VERIFICATION_OUTCOME.FOUND).length;
  const notFound = records.filter((record) => record.verificationOutcome === IQ_PRODUCT_VERIFICATION_OUTCOME.NOT_FOUND).length;
  const inconclusive = records.filter((record) => record.verificationOutcome === IQ_PRODUCT_VERIFICATION_OUTCOME.INCONCLUSIVE).length;
  if (found !== summary.found || notFound !== summary.notFoundLookupOnly || inconclusive !== summary.inconclusive) {
    throw new TypeError('stagingPacket outcome summary does not match the candidate records.');
  }
  return { batchId, records, summary, issues: {
    identicalDuplicateCandidateIds: [...packet.identicalDuplicateCandidateIds],
    conflictingCandidateIds: [...packet.conflictingCandidateIds],
    rejectedRecords: packet.rejectedRecords.map((item) => ({ ...item }))
  }};
}

function normalizeDecision(value, index, candidateIds, seenReviewIds) {
  const label = `decisions[${index}]`;
  if (!isObject(value)) throw new TypeError(`${label} must be an object.`);
  rejectUnknownKeys(value, DECISION_KEYS, label);
  const candidateId = requireText(value.candidateId, `${label}.candidateId`, 120);
  if (!candidateIds.has(candidateId)) throw new TypeError(`${label}.candidateId does not exist in the staging packet.`);
  if (!DECISIONS.has(value.decision)) throw new TypeError(`${label}.decision is unsupported.`);
  const reviewRecordId = requireText(value.reviewRecordId, `${label}.reviewRecordId`, 128);
  if (seenReviewIds.has(reviewRecordId)) throw new TypeError(`${label}.reviewRecordId must be unique.`);
  seenReviewIds.add(reviewRecordId);
  return Object.freeze({
    candidateId,
    decision: value.decision,
    reviewRecordId,
    reviewerRole: requireText(value.reviewerRole, `${label}.reviewerRole`, 100),
    reviewedAt: validateReviewTimestamp(value.reviewedAt, `${label}.reviewedAt`),
    reason: requireText(value.reason, `${label}.reason`, 1000, 10)
  });
}

/**
 * Build a local human-review audit packet. Decisions describe only whether the
 * submitted observation was adequately transcribed / evidenced; they do not
 * determine product registration, authenticity, safety, clinical use or price
 * publication. This function performs no persistence or network requests.
 */
export function createIqProductVerificationReviewPacket({ stagingPacket, decisions = [] } = {}) {
  const staged = validateStagingPacket(stagingPacket);
  if (!Array.isArray(decisions) || decisions.length > 500) {
    throw new TypeError('decisions must be an array with no more than 500 entries.');
  }
  const candidateIds = new Set(staged.records.map((record) => record.candidateId));
  const decisionByCandidate = new Map();
  const seenReviewIds = new Set();
  decisions.forEach((item, index) => {
    const decision = normalizeDecision(item, index, candidateIds, seenReviewIds);
    if (decisionByCandidate.has(decision.candidateId)) {
      throw new TypeError(`Duplicate review decision for candidate ${decision.candidateId}.`);
    }
    decisionByCandidate.set(decision.candidateId, decision);
  });

  const records = staged.records.map((candidate) => {
    const decision = decisionByCandidate.get(candidate.candidateId) ?? null;
    return Object.freeze({
      candidate,
      reviewStatus: decision ? decision.decision : 'pending-human-review',
      reviewDecision: decision
    });
  });
  const reviewed = records.filter((item) => item.reviewDecision !== null);
  const pending = records.filter((item) => item.reviewDecision === null);
  const count = (decision) => reviewed.filter((item) => item.reviewDecision.decision === decision).length;
  const confirmed = count(IQ_PRODUCT_VERIFICATION_REVIEW_DECISION.OBSERVATION_CONFIRMED);
  const rejected = count(IQ_PRODUCT_VERIFICATION_REVIEW_DECISION.OBSERVATION_REJECTED);
  const followUp = count(IQ_PRODUCT_VERIFICATION_REVIEW_DECISION.FOLLOW_UP_REQUIRED);
  const batchStatus = pending.length > 0
    ? (reviewed.length > 0 ? 'partially-reviewed' : 'pending-human-review')
    : followUp > 0 ? 'reviewed-with-follow-up'
      : rejected > 0 ? 'reviewed-with-rejections'
        : 'observations-reviewed-only';

  return Object.freeze({
    schemaVersion: IQ_PRODUCT_VERIFICATION_REVIEW_VERSION,
    batchId: staged.batchId,
    sourceId: 'IQ-GUDEA',
    jurisdiction: 'IQ',
    batchStatus,
    summary: Object.freeze({
      stagedCandidates: records.length,
      reviewedCandidates: reviewed.length,
      pendingCandidates: pending.length,
      observationConfirmed: confirmed,
      observationRejected: rejected,
      followUpRequired: followUp,
      upstreamIdenticalDuplicateIds: staged.issues.identicalDuplicateCandidateIds.length,
      upstreamConflictingCandidateIds: staged.issues.conflictingCandidateIds.length,
      upstreamRejectedRecords: staged.issues.rejectedRecords.length
    }),
    records: Object.freeze(records),
    upstreamIssues: Object.freeze(staged.issues),
    approvedForCatalogImport: false,
    catalogWritesPerformed: false,
    publicDisplayAllowed: false,
    clinicalActivationAllowed: false,
    sourceReusePermissionGranted: false,
    reviewerAuthenticationPerformed: false,
    reviewerCredentialsVerified: false,
    networkRequestsPerformed: false,
    writesPerformed: false,
    limitations: Object.freeze([
      'Observation-confirmed means only that the human reviewer accepted the transcription / evidence for this local record.',
      'It is not a legal determination of Iraqi registration, authenticity, quality, availability, or product safety.',
      'Observation-rejected rejects this submitted record only; it does not establish a product or source status.',
      'Follow-up-required and unreviewed candidates remain unresolved.',
      'Reviewer role is a supplied audit label only; reviewer identity and professional credentials are not authenticated or verified by this module.',
      'GUDEA commercial reuse, caching, redistribution, and automated access remain subject to written permission.',
      'No catalogue import, public display, clinical activation, database write, or network request is permitted by this packet.'
    ])
  });
}
