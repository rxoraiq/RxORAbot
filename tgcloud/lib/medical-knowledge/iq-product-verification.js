/**
 * Review-only intake for manually observed Iraqi product verification results.
 * This module does not call GUDEA, scrape pages, persist data, import a catalogue,
 * or make clinical / regulatory conclusions.
 */
export const IQ_PRODUCT_VERIFICATION_VERSION = '3.7.0-review-only';

export const IQ_PRODUCT_VERIFICATION_OUTCOME = Object.freeze({
  FOUND: 'found',
  NOT_FOUND: 'not-found-in-lookup',
  INCONCLUSIVE: 'inconclusive'
});

const OUTCOMES = new Set(Object.values(IQ_PRODUCT_VERIFICATION_OUTCOME));
const METHODS = new Set(['manual-qr-verification', 'manual-official-portal-search']);
const PRODUCT_FIELDS = new Set([
  'productName', 'genericName', 'activeIngredients', 'brandName', 'strength',
  'dosageForm', 'manufacturer', 'registrationNumber', 'packSize'
]);
const PRICE_FIELDS = new Set(['amount', 'currency', 'packBasis']);
const EVIDENCE_FIELDS = new Set(['sourceLocator', 'observedAt', 'verificationMethod', 'artifactSha256', 'qrPayloadSha256', 'reviewerRole']);

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function requireText(value, label, max = 500) {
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

function validateDate(value, label) {
  const text = requireText(value, label, 40);
  if (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/.test(text)) {
    throw new TypeError(`${label} must be an ISO date or offset-aware ISO timestamp.`);
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) throw new TypeError(`${label} must be a valid date.`);
  return text;
}

function validateOfficialLocator(value) {
  const text = requireText(value, 'evidence.sourceLocator', 2048);
  let parsed;
  try { parsed = new URL(text); } catch { throw new TypeError('evidence.sourceLocator must be a valid HTTPS GUDEA URL.'); }
  const host = parsed.hostname.toLowerCase();
  if (parsed.protocol !== 'https:' || !(host === 'gudea.gov.iq' || host.endsWith('.gudea.gov.iq'))) {
    throw new TypeError('evidence.sourceLocator must use the official gudea.gov.iq HTTPS domain.');
  }
  if (parsed.username || parsed.password) throw new TypeError('evidence.sourceLocator must not contain credentials.');
  return parsed.toString();
}

function validateHash(value, label) {
  if (value === undefined || value === null || value === '') return null;
  const text = requireText(value, label, 64).toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(text)) throw new TypeError(`${label} must be a SHA-256 hex digest.`);
  return text;
}

function normalizeProduct(value) {
  if (!isObject(value)) throw new TypeError('product must be an object when outcome is found.');
  rejectUnknownKeys(value, PRODUCT_FIELDS, 'product');
  const productName = requireText(value.productName, 'product.productName', 300);
  const activeIngredients = value.activeIngredients ?? [];
  if (!Array.isArray(activeIngredients) || activeIngredients.length > 30) {
    throw new TypeError('product.activeIngredients must be an array with at most 30 entries.');
  }
  const normalizedIngredients = activeIngredients.map((item, index) => requireText(item, `product.activeIngredients[${index}]`, 200));
  return Object.freeze({
    productName,
    genericName: value.genericName == null ? null : requireText(value.genericName, 'product.genericName', 300),
    activeIngredients: Object.freeze([...new Set(normalizedIngredients)]),
    brandName: value.brandName == null ? null : requireText(value.brandName, 'product.brandName', 300),
    strength: value.strength == null ? null : requireText(value.strength, 'product.strength', 120),
    dosageForm: value.dosageForm == null ? null : requireText(value.dosageForm, 'product.dosageForm', 120),
    manufacturer: value.manufacturer == null ? null : requireText(value.manufacturer, 'product.manufacturer', 300),
    registrationNumber: value.registrationNumber == null ? null : requireText(value.registrationNumber, 'product.registrationNumber', 120),
    packSize: value.packSize == null ? null : requireText(value.packSize, 'product.packSize', 120)
  });
}

function normalizePrice(value) {
  if (value === undefined || value === null) return null;
  if (!isObject(value)) throw new TypeError('priceObservation must be an object.');
  rejectUnknownKeys(value, PRICE_FIELDS, 'priceObservation');
  if (!Number.isFinite(value.amount) || value.amount <= 0) throw new TypeError('priceObservation.amount must be a positive number.');
  const currency = requireText(value.currency, 'priceObservation.currency', 3).toUpperCase();
  if (currency !== 'IQD') throw new TypeError('GUDEA price observations must use IQD.');
  return Object.freeze({
    amount: value.amount,
    currency: 'IQD',
    priceKind: 'official-patient-price',
    packBasis: requireText(value.packBasis, 'priceObservation.packBasis', 160),
    displayAllowed: false
  });
}

function normalizeEvidence(value) {
  if (!isObject(value)) throw new TypeError('evidence must be an object.');
  rejectUnknownKeys(value, EVIDENCE_FIELDS, 'evidence');
  const verificationMethod = requireText(value.verificationMethod, 'evidence.verificationMethod', 60);
  if (!METHODS.has(verificationMethod)) throw new TypeError('evidence.verificationMethod is unsupported.');
  return Object.freeze({
    sourceLocator: validateOfficialLocator(value.sourceLocator),
    observedAt: validateDate(value.observedAt, 'evidence.observedAt'),
    verificationMethod,
    artifactSha256: validateHash(value.artifactSha256, 'evidence.artifactSha256'),
    qrPayloadSha256: validateHash(value.qrPayloadSha256, 'evidence.qrPayloadSha256'),
    reviewerRole: requireText(value.reviewerRole, 'evidence.reviewerRole', 100)
  });
}

/**
 * Build a non-persistent, non-publishable candidate from a human's manual
 * observation of the official Iraqi GUDEA portal. A not-found result is only
 * a lookup outcome and never means unregistered, counterfeit, or unsafe.
 */
export function createIqProductVerificationCandidate(input = {}) {
  if (!isObject(input)) throw new TypeError('input must be an object.');
  const allowed = new Set(['candidateId', 'verificationOutcome', 'evidence', 'product', 'priceObservation']);
  rejectUnknownKeys(input, allowed, 'input');
  const candidateId = requireText(input.candidateId, 'candidateId', 120);
  const verificationOutcome = requireText(input.verificationOutcome, 'verificationOutcome', 40);
  if (!OUTCOMES.has(verificationOutcome)) throw new TypeError('verificationOutcome is unsupported.');
  const evidence = normalizeEvidence(input.evidence);

  let product = null;
  let priceObservation = null;
  if (verificationOutcome === IQ_PRODUCT_VERIFICATION_OUTCOME.FOUND) {
    product = normalizeProduct(input.product);
    priceObservation = normalizePrice(input.priceObservation);
  } else if (input.product != null || input.priceObservation != null) {
    throw new TypeError('product and priceObservation are allowed only when verificationOutcome is found.');
  }

  return Object.freeze({
    schemaVersion: IQ_PRODUCT_VERIFICATION_VERSION,
    candidateId,
    sourceId: 'IQ-GUDEA',
    sourceUseStatus: 'terms-review-required',
    verificationOutcome,
    marketMatchStatus: verificationOutcome === IQ_PRODUCT_VERIFICATION_OUTCOME.FOUND
      ? 'manual-local-verification-candidate'
      : verificationOutcome === IQ_PRODUCT_VERIFICATION_OUTCOME.NOT_FOUND
        ? 'not-found-in-this-lookup-only'
        : 'verification-inconclusive',
    product,
    priceObservation,
    evidence,
    reviewStatus: 'pending-human-review',
    candidateOnly: true,
    catalogImportAllowed: false,
    publicDisplayAllowed: false,
    clinicalStatus: 'unavailable',
    clinicalUseEligible: false,
    writesPerformed: false,
    limitations: Object.freeze([
      'Manual observation only; no GUDEA API call or automated scraping was performed.',
      'A not-found lookup is not evidence of non-registration, counterfeit status, poor quality, or lack of availability.',
      'Commercial reuse, caching, redistribution, and automated access remain subject to written permission.',
      'This record is not clinical evidence and cannot activate dosing, interaction, allergy, or other safety rules.'
    ])
  });
}

export function canPublishIqProductVerificationCandidate() {
  return false;
}
