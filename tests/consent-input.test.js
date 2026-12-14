import test from 'node:test';
import assert from 'node:assert/strict';
import { validateConsentInput } from '../tgcloud/lib/consent-input.js';

const VERSION = '2026-12-14-v1';

test('accepts explicit grant and withdrawal choices for allowed consent types', () => {
  assert.deepEqual(
    validateConsentInput({ consentType: 'health_data_processing', granted: true, policyVersion: VERSION }, VERSION),
    { ok: true, value: { consentType: 'health_data_processing', granted: true } }
  );
  assert.deepEqual(
    validateConsentInput({ consentType: 'health_data_processing', granted: false, policyVersion: VERSION }, VERSION),
    { ok: true, value: { consentType: 'health_data_processing', granted: false } }
  );
});

test('rejects missing, string, numeric and null consent choices instead of treating them as withdrawal', () => {
  for (const granted of [undefined, 'false', 'true', 0, 1, null]) {
    assert.equal(
      validateConsentInput({ consentType: 'health_data_processing', granted, policyVersion: VERSION }, VERSION).code,
      'INVALID_CONSENT_CHOICE'
    );
  }
});

test('rejects unknown consent categories and malformed input containers', () => {
  assert.equal(validateConsentInput([], VERSION).code, 'INVALID_CONSENT');
  assert.equal(validateConsentInput(null, VERSION).code, 'INVALID_CONSENT');
  assert.equal(validateConsentInput({ consentType: 'admin', granted: true, policyVersion: VERSION }, VERSION).code, 'INVALID_CONSENT');
});

test('requires the exact current policy version', () => {
  assert.equal(
    validateConsentInput({ consentType: 'privacy_ack', granted: true, policyVersion: 'old' }, VERSION).code,
    'POLICY_VERSION_MISMATCH'
  );
});

test('optional analytics and marketing cannot be marked mandatory', () => {
  for (const consentType of ['optional_analytics', 'marketing']) {
    assert.equal(
      validateConsentInput({ consentType, granted: true, required: true, policyVersion: VERSION }, VERSION).code,
      'OPTIONAL_CONSENT_REQUIRED'
    );
  }
});
