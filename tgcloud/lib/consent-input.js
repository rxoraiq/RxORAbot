const ALLOWED_CONSENT_TYPES = new Set([
  'terms_ack',
  'privacy_ack',
  'health_data_processing',
  'optional_analytics',
  'marketing'
]);

export function validateConsentInput(input, policyVersion) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, code: 'INVALID_CONSENT' };
  }

  const { consentType, granted } = input;

  if (typeof consentType !== 'string' || !ALLOWED_CONSENT_TYPES.has(consentType)) {
    return { ok: false, code: 'INVALID_CONSENT' };
  }

  if (typeof granted !== 'boolean') {
    return { ok: false, code: 'INVALID_CONSENT_CHOICE' };
  }

  if (typeof policyVersion !== 'string' || input.policyVersion !== policyVersion) {
    return { ok: false, code: 'POLICY_VERSION_MISMATCH' };
  }

  if ((consentType === 'optional_analytics' || consentType === 'marketing') &&
      input.required === true) {
    return { ok: false, code: 'OPTIONAL_CONSENT_REQUIRED' };
  }

  return {
    ok: true,
    value: {
      consentType,
      granted
    }
  };
}
