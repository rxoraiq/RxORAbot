import {
  KNOWLEDGE_STATUS,
  evaluateEvidenceForClinicalUse
} from './contracts.js';

/**
 * RxORA Drug Safety Engine — coverage and evidence orchestration only.
 * This foundation does not calculate clinical risk or issue safety clearance.
 */
export const DRUG_SAFETY_ENGINE_VERSION = '3.5.0-foundation';

export const DRUG_SAFETY_DOMAINS = Object.freeze([
  { id: 'interactions', knowledgeDomain: 'interaction', labelEn: 'Drug–drug interactions', labelAr: 'التداخلات الدوائية' },
  { id: 'allergy-screening', knowledgeDomain: 'allergy', labelEn: 'Allergy screening', labelAr: 'فحص الحساسية' },
  { id: 'contraindications', knowledgeDomain: 'contraindication', labelEn: 'Contraindications', labelAr: 'موانع الاستعمال' },
  { id: 'precautions', knowledgeDomain: 'precaution', labelEn: 'Precautions', labelAr: 'الاحتياطات' },
  { id: 'duplicate-therapy', knowledgeDomain: 'duplicate-therapy', labelEn: 'Duplicate therapy', labelAr: 'تكرار العلاج' },
  { id: 'renal-adjustment', knowledgeDomain: 'renal-adjustment', labelEn: 'Renal adjustment', labelAr: 'تعديل الجرعة في القصور الكلوي' },
  { id: 'hepatic-adjustment', knowledgeDomain: 'hepatic-adjustment', labelEn: 'Hepatic adjustment', labelAr: 'تعديل الجرعة في القصور الكبدي' },
  { id: 'pregnancy', knowledgeDomain: 'pregnancy', labelEn: 'Pregnancy', labelAr: 'الحمل' },
  { id: 'lactation', knowledgeDomain: 'lactation', labelEn: 'Lactation', labelAr: 'الرضاعة' },
  { id: 'pediatric-safety', knowledgeDomain: 'pediatric', labelEn: 'Pediatric safety', labelAr: 'سلامة الأطفال' },
  { id: 'adverse-effects', knowledgeDomain: 'adverse-effect', labelEn: 'Adverse effects', labelAr: 'التأثيرات الجانبية' },
  { id: 'monitoring', knowledgeDomain: 'monitoring', labelEn: 'Monitoring', labelAr: 'المراقبة' }
]);

const ENGINE_STATUSES = Object.freeze({
  UNAVAILABLE: 'unavailable',
  NEEDS_REVIEW: 'needs-review',
  CONFLICTING: 'conflicting',
  EXPIRED: 'expired',
  EVIDENCE_READY_NOT_ASSESSED: 'evidence-ready-not-assessed'
});

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function requireArray(value, label) {
  if (!Array.isArray(value)) throw new TypeError(`${label} must be an array.`);
  return value;
}

function requireNonEmptyString(value, label) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`${label} must be a non-empty string.`);
  }
  return value.trim();
}

function summarizeEvidenceStatus(evaluations) {
  if (evaluations.some((item) => item.status === KNOWLEDGE_STATUS.CONFLICTING)) {
    return { status: ENGINE_STATUSES.CONFLICTING, reason: 'conflicting_evidence_present' };
  }
  if (evaluations.some((item) => item.status === KNOWLEDGE_STATUS.EXPIRED)) {
    return { status: ENGINE_STATUSES.EXPIRED, reason: 'expired_evidence_present' };
  }
  if (evaluations.some((item) => item.status === KNOWLEDGE_STATUS.NEEDS_REVIEW || item.status === KNOWLEDGE_STATUS.PENDING_REVIEW)) {
    return { status: ENGINE_STATUSES.NEEDS_REVIEW, reason: 'clinical_review_or_audit_missing' };
  }
  if (evaluations.some((item) => item.eligible === true)) {
    return {
      status: ENGINE_STATUSES.EVIDENCE_READY_NOT_ASSESSED,
      reason: 'evidence_gate_passed_but_clinical_rule_evaluation_is_not_implemented'
    };
  }
  return {
    status: ENGINE_STATUSES.UNAVAILABLE,
    reason: evaluations[0]?.reason || 'evidence_not_eligible_for_clinical_use'
  };
}

/**
 * Build a fail-closed safety assessment envelope.
 *
 * `medicationRecords` must be records already selected by the caller. Their
 * identifiers are not trusted as confirmed identities unless listed in
 * `identityConfirmedMedicationIds`. Facts are inspected only for provenance,
 * source permission, jurisdiction, population and review readiness.
 *
 * Even when evidence passes those gates, the result remains
 * `evidence-ready-not-assessed`: no interaction or clinical risk algorithm is
 * implemented in this foundation. No domain can return a negative/clear result.
 */
export function createDrugSafetyAssessment(input = {}) {
  if (!isRecord(input)) throw new TypeError('Drug safety input must be an object.');

  const jurisdiction = requireNonEmptyString(input.jurisdiction ?? 'IQ', 'Jurisdiction');
  const populationScope = requireNonEmptyString(input.populationScope ?? 'unknown', 'Population scope');
  const asOf = input.asOf ?? null;
  if (asOf !== null && (typeof asOf !== 'string' || asOf.trim() === '')) {
    throw new TypeError('asOf must be a non-empty ISO date string or null.');
  }

  const medicationRecords = requireArray(input.medicationRecords ?? [], 'medicationRecords');
  const confirmedIdsInput = requireArray(input.identityConfirmedMedicationIds ?? [], 'identityConfirmedMedicationIds');
  const confirmedIds = new Set(confirmedIdsInput.map((id) => requireNonEmptyString(id, 'Confirmed medication ID')));

  for (const [index, record] of medicationRecords.entries()) {
    if (!isRecord(record)) throw new TypeError(`medicationRecords[${index}] must be an object.`);
    requireNonEmptyString(record.id, `medicationRecords[${index}].id`);
    requireArray(record.facts ?? [], `medicationRecords[${index}].facts`);
  }

  const confirmedRecords = medicationRecords.filter((record) => confirmedIds.has(record.id));
  const domainResults = DRUG_SAFETY_DOMAINS.map((domain) => {
    const matchingFacts = confirmedRecords.flatMap((record) => record.facts ?? [])
      .filter((fact) => isRecord(fact) && fact.domain === domain.knowledgeDomain);

    let summary;
    if (confirmedRecords.length === 0) {
      summary = { status: ENGINE_STATUSES.UNAVAILABLE, reason: 'no_confirmed_medication_identity' };
    } else if (matchingFacts.length === 0) {
      summary = { status: ENGINE_STATUSES.UNAVAILABLE, reason: 'no_domain_evidence' };
    } else {
      const context = { jurisdictions: [jurisdiction], populationScope, asOf };
      const evaluations = matchingFacts.map((fact) => {
        if (typeof fact.jurisdiction !== 'string' || fact.jurisdiction !== jurisdiction) {
          return { status: KNOWLEDGE_STATUS.UNAVAILABLE, eligible: false, reason: 'source_jurisdiction_mismatch' };
        }
        if (typeof fact.populationScope !== 'string' || fact.populationScope !== populationScope) {
          return { status: KNOWLEDGE_STATUS.UNAVAILABLE, eligible: false, reason: 'source_population_scope_mismatch' };
        }
        return evaluateEvidenceForClinicalUse(fact, context);
      });
      summary = summarizeEvidenceStatus(evaluations);
    }

    return Object.freeze({
      id: domain.id,
      knowledgeDomain: domain.knowledgeDomain,
      status: summary.status,
      checked: false,
      evidenceCount: matchingFacts.length,
      reason: summary.reason,
      clinicalResult: null
    });
  });

  const hasEvidenceReady = domainResults.some((domain) => domain.status === ENGINE_STATUSES.EVIDENCE_READY_NOT_ASSESSED);
  const hasReviewRequired = domainResults.some((domain) => domain.status === ENGINE_STATUSES.NEEDS_REVIEW);
  const hasConflict = domainResults.some((domain) => domain.status === ENGINE_STATUSES.CONFLICTING);
  const hasExpired = domainResults.some((domain) => domain.status === ENGINE_STATUSES.EXPIRED);
  const coverageStatus = hasConflict ? 'conflicting-evidence'
    : hasExpired ? 'expired-evidence'
      : hasReviewRequired ? 'needs-review'
        : hasEvidenceReady ? 'evidence-present-not-assessed'
          : 'unavailable';

  return Object.freeze({
    engineVersion: DRUG_SAFETY_ENGINE_VERSION,
    assessmentStatus: 'not-performed',
    coverageStatus,
    jurisdiction,
    populationScope,
    medicationRecordCount: medicationRecords.length,
    confirmedMedicationCount: confirmedRecords.length,
    clinicalClearance: false,
    mayDeclareNoInteraction: false,
    mayDeclareNoAllergy: false,
    mayDeclareNoContraindication: false,
    mayDeclareNoDuplicateTherapy: false,
    requiresProfessionalReview: true,
    evidenceFlags: Object.freeze({
      reviewRequired: hasReviewRequired,
      conflicting: hasConflict,
      expired: hasExpired
    }),
    domains: Object.freeze(domainResults)
  });
}

export function getDrugSafetyDomain(domainId) {
  return DRUG_SAFETY_DOMAINS.find((domain) => domain.id === domainId) ?? null;
}

export const DRUG_SAFETY_ENGINE_STATUS = ENGINE_STATUSES;
