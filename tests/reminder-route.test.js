import test from 'node:test';
import assert from 'node:assert/strict';
import { getInitialPage } from '../miniapp/src/reminder-route.js';
import { buildMiniAppPageUrl } from '../tgcloud/lib/miniapp-url.js';

test('opens the reminders page only for the explicit schedule route', () => {
  assert.equal(getInitialPage('?page=schedule'), 'schedule');
  assert.equal(getInitialPage('?page=admin'), 'home');
  assert.equal(getInitialPage('?page=unknown'), 'home');
  assert.equal(getInitialPage(''), 'home');
});

test('builds a safe HTTPS Mini App schedule URL and preserves existing parameters', () => {
  assert.equal(buildMiniAppPageUrl('https://example.com/app?theme=dark', 'schedule'), 'https://example.com/app?theme=dark&page=schedule');
  assert.equal(buildMiniAppPageUrl('http://example.com/app', 'schedule'), null);
  assert.equal(buildMiniAppPageUrl('https://user:pass@example.com/app', 'schedule'), null);
  assert.equal(buildMiniAppPageUrl('https://example.com/app', 'admin'), null);
  assert.equal(buildMiniAppPageUrl('not-a-url', 'schedule'), null);
});
