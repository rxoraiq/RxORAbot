/**
 * RxORA Trust Layer registry.
 * This is a fail-closed capability/status registry, not a drug database.
 * Clinical checks must remain unavailable until an approved source is integrated,
 * versioned, licensed for the intended use, and independently reviewed.
 */
export const TRUST_LAYER_VERSION = '3.3.0';

const DOMAINS = Object.freeze([
  { id: 'drug-monographs', labelEn: 'Drug monographs', labelAr: 'المعلومات الدوائية' },
  { id: 'interactions', labelEn: 'Drug interactions', labelAr: 'التداخلات الدوائية' },
  { id: 'contraindications', labelEn: 'Contraindications', labelAr: 'موانع الاستعمال' },
  { id: 'special-populations', labelEn: 'Pregnancy, lactation & age', labelAr: 'الحمل والرضاعة والفئات العمرية' },
  { id: 'renal-hepatic', labelEn: 'Renal & hepatic adjustments', labelAr: 'تعديلات الكلى والكبد' },
  { id: 'pediatric-dosing', labelEn: 'Pediatric dosing references', labelAr: 'مراجع جرعات الأطفال' },
  { id: 'alternatives-prices', labelEn: 'Alternatives & regional prices', labelAr: 'البدائل والأسعار المحلية' }
]);

export function getMedicalTrustSnapshot() {
  return Object.freeze({
    registryVersion: TRUST_LAYER_VERSION,
    overallStatus: 'unavailable',
    clinicalChecksEnabled: false,
    source: null,
    sourceVersion: null,
    sourceUpdatedAt: null,
    locallyReviewedAt: null,
    jurisdiction: null,
    coverage: 'none',
    domains: DOMAINS.map(domain => Object.freeze({ ...domain, status: 'unavailable', checked: false }))
  });
}

/** Never convert missing coverage into a reassuring negative result. */
export function resolveClinicalCheckStatus(snapshot, domainId) {
  if (!snapshot || snapshot.clinicalChecksEnabled !== true) return 'unavailable';
  const domain = snapshot.domains?.find(item => item.id === domainId);
  if (!domain || domain.status === 'unavailable') return 'unavailable';
  if (domain.status === 'needs-review') return 'needs-review';
  if (domain.status === 'limited-evidence') return 'limited-evidence';
  if (domain.status === 'verified' && domain.checked === true) return 'verified';
  return 'unavailable';
}
