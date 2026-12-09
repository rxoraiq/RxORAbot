import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldEnableLocalPreview } from '../miniapp/src/localPreview.js';

test('enables demo on localhost when Telegram is not initialized', () => {
  assert.equal(shouldEnableLocalPreview('127.0.0.1', false, false), true);
  assert.equal(shouldEnableLocalPreview('localhost', false, false), true);
});

test('does not enable demo on hosted origins', () => {
  assert.equal(shouldEnableLocalPreview('app9244204074.tgcloud.ai', false, false), false);
  assert.equal(shouldEnableLocalPreview('rxora.example.com', false, false), false);
});

test('authenticated Telegram runtime takes precedence even on loopback', () => {
  assert.equal(shouldEnableLocalPreview('localhost', true, true), false);
});

test('incomplete Telegram bootstrap on loopback falls back to local preview', () => {
  assert.equal(shouldEnableLocalPreview('localhost', true, false), true);
  assert.equal(shouldEnableLocalPreview('localhost', false, true), true);
});
