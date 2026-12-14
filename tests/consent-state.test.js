import test from 'node:test';
import assert from 'node:assert/strict';
import { isLatestConsentGranted } from '../tgcloud/lib/consent-state.js';

test('consent is granted only when the latest consent record explicitly grants it', () => {
  assert.equal(isLatestConsentGranted({ granted: true }), true);
  assert.equal(isLatestConsentGranted({ granted: false }), false);
  assert.equal(isLatestConsentGranted(null), false);
  assert.equal(isLatestConsentGranted({ granted: 1 }), false);
});
