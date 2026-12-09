import test from 'node:test';
import assert from 'node:assert/strict';
import { getMedicalTrustSnapshot, resolveClinicalCheckStatus, TRUST_LAYER_VERSION } from '../miniapp/src/medical/trust-layer.js';

test('trust registry fails closed while no clinical source is connected', () => {
  const snapshot = getMedicalTrustSnapshot();
  assert.equal(snapshot.registryVersion, TRUST_LAYER_VERSION);
  assert.equal(snapshot.overallStatus, 'unavailable');
  assert.equal(snapshot.clinicalChecksEnabled, false);
  assert.equal(snapshot.source, null);
  assert.equal(snapshot.sourceVersion, null);
  assert.equal(snapshot.sourceUpdatedAt, null);
  assert.equal(snapshot.coverage, 'none');
  assert.ok(snapshot.domains.length >= 5);
  assert.ok(snapshot.domains.every(domain => domain.status === 'unavailable' && domain.checked === false));
});

test('missing or incomplete coverage can never be presented as verified', () => {
  const snapshot = getMedicalTrustSnapshot();
  assert.equal(resolveClinicalCheckStatus(snapshot, 'interactions'), 'unavailable');
  assert.equal(resolveClinicalCheckStatus(snapshot, 'not-a-domain'), 'unavailable');
  assert.equal(resolveClinicalCheckStatus(null, 'interactions'), 'unavailable');
});

test('trust resolver only returns verified for an explicitly checked verified domain', () => {
  const snapshot = { clinicalChecksEnabled: true, domains: [{ id: 'interactions', status: 'verified', checked: true }] };
  assert.equal(resolveClinicalCheckStatus(snapshot, 'interactions'), 'verified');
  snapshot.domains[0].checked = false;
  assert.equal(resolveClinicalCheckStatus(snapshot, 'interactions'), 'unavailable');
});
