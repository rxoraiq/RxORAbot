import { getSourceById, isSourceEligibleForCommercialIngestion } from './source-registry.js';

export const MEDICAL_KNOWLEDGE_CONTRACT_VERSION = '1.0.0';

export const KNOWLEDGE_STATUS = Object.freeze({
  VERIFIED: 'verified',
  PENDING_REVIEW: 'pending-review',
  NEEDS_REVIEW: 'needs-review',
  CONFLICTING: 'conflicting',
  EXPIRED: 'expired',
  UNAVAILABLE: 'unavailable',
  NOT_APPLICABLE: 'not-applicable'
});

export const CLINICAL_DOMAINS = Object.freeze([
  'monograph', 'indication', 'dose', 'route', 'frequency', 'duration',
  'contraindication', 'precaution', 'interaction', 'allergy', 'duplicate-therapy', 'renal-adjustment',
  'hepatic-adjustment', 'pregnancy', 'lactation', 'pediatric', 'geriatric',
  'adverse-effect', 'monitoring', 'reconstitution', 'dilution', 'compatibility',
  'stability', 'storage', 'price'
]);

const isNonEmpty = (value) => typeof value === 'string' && value.trim().length > 0;
const isArray = Array.isArray;

export function normalizeMedicationQuery(value) {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFKC')
    .toLocaleLowerCase('en')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/\u0640/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/[ـ\s]+/g, ' ')
    .trim();
}

export function validateSourceReference(reference) {
  const errors = [];
  if (!reference || typeof reference !== 'object') return { valid: false, errors: ['reference must be an object'] };
  if (!isNonEmpty(reference.sourceId)) errors.push('sourceId is required');
  if (!getSourceById(reference.sourceId)) errors.push('sourceId is not registered');
  if (!isNonEmpty(reference.sourceVersion)) errors.push('sourceVersion is required');
  if (!isNonEmpty(reference.locator)) errors.push('locator (page, section, label ID, or record ID) is required');
  if (!isNonEmpty(reference.retrievedAt)) errors.push('retrievedAt is required');
  return { valid: errors.length === 0, errors };
}

export function validateMedicationRecord(record) {
  const errors = [];
  if (!record || typeof record !== 'object') return { valid: false, errors: ['record must be an object'] };
  if (!isNonEmpty(record.id)) errors.push('id is required');
  if (!isNonEmpty(record.genericName)) errors.push('genericName is required');
  if (!isArray(record.names) || record.names.length === 0) errors.push('names must contain at least one entry');
  if (!isArray(record.ingredients) || record.ingredients.length === 0) errors.push('ingredients must contain at least one entry');
  if (!isArray(record.products)) errors.push('products must be an array');
  if (!isArray(record.facts)) errors.push('facts must be an array');
  for (const [index, fact] of (record.facts ?? []).entries()) {
    if (!CLINICAL_DOMAINS.includes(fact.domain)) errors.push(`facts[${index}].domain is unsupported`);
    if (!Object.values(KNOWLEDGE_STATUS).includes(fact.status)) errors.push(`facts[${index}].status is unsupported`);
    const sourceValidation = validateSourceReference(fact.evidence);
    if (!sourceValidation.valid) errors.push(...sourceValidation.errors.map((error) => `facts[${index}].evidence: ${error}`));
  }
  return { valid: errors.length === 0, errors };
}

export function evaluateEvidenceForClinicalUse(fact, context = {}) {
  const unavailable = (reason) => ({ status: KNOWLEDGE_STATUS.UNAVAILABLE, eligible: false, reason });
  if (!fact || typeof fact !== 'object') return unavailable('fact_missing');
  if (fact.status === KNOWLEDGE_STATUS.CONFLICTING) return { status: KNOWLEDGE_STATUS.CONFLICTING, eligible: false, reason: 'conflicting_sources' };
  if (fact.status === KNOWLEDGE_STATUS.EXPIRED) return { status: KNOWLEDGE_STATUS.EXPIRED, eligible: false, reason: 'evidence_expired' };
  if (fact.status !== KNOWLEDGE_STATUS.VERIFIED) return { status: fact.status || KNOWLEDGE_STATUS.UNAVAILABLE, eligible: false, reason: 'fact_not_verified' };

  const refValidation = validateSourceReference(fact.evidence);
  if (!refValidation.valid) return unavailable('evidence_reference_incomplete');
  const source = getSourceById(fact.evidence.sourceId);
  if (!isSourceEligibleForCommercialIngestion(source)) return unavailable('source_not_approved_for_commercial_ingestion');
  if (!source.jurisdiction?.includes('GLOBAL') && !source.jurisdiction?.includes(fact.jurisdiction)) {
    return unavailable('source_jurisdiction_mismatch');
  }
  if (fact.domain && !source.contentDomains?.some((domain) => domain === fact.domain || domain === `${fact.domain}s`)) {
    return unavailable('source_domain_not_covered');
  }
  if (fact.review?.status !== 'approved') return { status: KNOWLEDGE_STATUS.NEEDS_REVIEW, eligible: false, reason: 'clinical_review_missing' };
  if (source.clinicalUseEligible !== true) return unavailable('source_not_approved_for_clinical_decision_support');
  if (!isNonEmpty(fact.review?.reviewedAt) || !isNonEmpty(fact.review?.reviewerRole)) {
    return { status: KNOWLEDGE_STATUS.NEEDS_REVIEW, eligible: false, reason: 'review_audit_missing' };
  }
  if (!isNonEmpty(fact.jurisdiction) || !isArray(context.jurisdictions) || !context.jurisdictions.includes(fact.jurisdiction)) {
    return unavailable('jurisdiction_not_confirmed');
  }
  if (!isNonEmpty(fact.populationScope) || !isNonEmpty(context.populationScope) || fact.populationScope !== context.populationScope) {
    return unavailable('population_scope_mismatch');
  }
  if (!isNonEmpty(fact.effectiveFrom)) return unavailable('effective_date_missing');
  if (fact.effectiveTo && context.asOf && context.asOf > fact.effectiveTo) {
    return { status: KNOWLEDGE_STATUS.EXPIRED, eligible: false, reason: 'fact_outside_effective_period' };
  }
  return { status: KNOWLEDGE_STATUS.VERIFIED, eligible: true, reason: 'source_scope_and_review_passed', sourceId: source.id };
}

export function validatePriceRecord(price) {
  const errors = [];
  const priceKinds = ['official-patient-price', 'procurement-award', 'tender-offer', 'pharmacy-observed', 'other'];
  if (!price || typeof price !== 'object') return { valid: false, errors: ['price must be an object'] };
  if (!Number.isFinite(price.amount) || price.amount < 0) errors.push('amount must be a non-negative number');
  if (!isNonEmpty(price.currency)) errors.push('currency is required');
  if (!priceKinds.includes(price.priceKind)) errors.push('priceKind is unsupported');
  if (!isNonEmpty(price.packBasis)) errors.push('packBasis is required');
  if (!isNonEmpty(price.jurisdiction)) errors.push('jurisdiction is required');
  if (!validateSourceReference(price.evidence).valid) errors.push('price evidence reference is incomplete');
  if (!isNonEmpty(price.observedAt)) errors.push('observedAt is required');
  return { valid: errors.length === 0, errors };
}

export function searchMedicationCatalog(query, records = []) {
  const normalized = normalizeMedicationQuery(query);
  if (!normalized) return { status: KNOWLEDGE_STATUS.UNAVAILABLE, matches: [], reason: 'empty_query' };
  const matches = records.filter((record) => {
    const candidates = [record.genericName, ...(record.names ?? []), ...(record.synonyms ?? []), ...(record.ingredients ?? [])];
    return candidates.some((candidate) => normalizeMedicationQuery(candidate).includes(normalized));
  });
  if (matches.length === 0) return { status: KNOWLEDGE_STATUS.UNAVAILABLE, matches: [], reason: 'no_local_match' };
  return { status: 'candidate-match', matches, reason: matches.length > 1 ? 'ambiguous_multiple_matches' : 'single_candidate_requires_product_confirmation' };
}

/** A shared, provenance-preserving envelope for the future AI, OCR and calculation adapters. */
export function createMedicalKnowledgeEnvelope({ task, jurisdiction = 'IQ', medicationCandidates = [], patientContext = null, calculation = null, facts = [] } = {}) {
  const allowedTasks = ['assistant-explanation', 'prescription-extraction', 'dose-calculation', 'drug-safety-review', 'product-lookup'];
  if (!allowedTasks.includes(task)) throw new TypeError('Unsupported medical knowledge task');
  return Object.freeze({
    contractVersion: MEDICAL_KNOWLEDGE_CONTRACT_VERSION,
    task,
    jurisdiction,
    medicationCandidates: medicationCandidates.map((item) => ({ medicationId: item.id ?? null, candidateOnly: true })),
    patientContext: patientContext ? { completeness: 'caller-provided', clinicalApproval: false } : null,
    calculation: calculation ? { engineResult: calculation, clinicalDecision: false } : null,
    evidence: facts.map((fact) => ({
      domain: fact.domain,
      status: fact.status,
      eligible: false,
      sourceId: fact.evidence?.sourceId ?? null,
      sourceVersion: fact.evidence?.sourceVersion ?? null,
      locator: fact.evidence?.locator ?? null
    })),
    safety: {
      mayGenerateDose: false,
      mayDeclareNoInteractionWithoutCoverage: false,
      mayInferMissingPatientData: false,
      requiresProfessionalReview: true
    }
  });
}
