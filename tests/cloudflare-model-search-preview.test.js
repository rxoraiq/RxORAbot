import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fetchCloudflareModelSearchPreview,
  normalizeCloudflareModelSearchPreviewItem
} from '../cloudflare/ai-gateway/src/cloudflare-model-search-preview.js';

const ACCOUNT = '0123456789abcdef0123456789abcdef';
const TOKEN = 'cloudflare-preview-test-token-123';
function item(overrides = {}) {
  return {
    id: '550e8400-e29b-41d4-a716-446655440000',
    source: 1,
    name: '@cf/vendor/model-example',
    description: 'An example model description.',
    task: { id: 1, name: 'Text Generation', description: 'Generate text.' },
    created_at: '2026-12-10T12:00:00.000Z',
    tags: ['text', 'chat'],
    properties: [
      { property_id: 'context_window', value: '32768' },
      { property_id: 'price', value: [{ unit: 'million tokens', price: 0, currency: 'USD' }] },
      { property_id: 'reasoning_effort', value: { supported: ['low', 'medium'] } }
    ],
    ...overrides
  };
}
function envelope(result) { return { success: true, errors: [], messages: [], result }; }
function response(payload) { return new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } }); }

test('validates observed Cloudflare items while preserving source values as unclassified metadata', () => {
  const parsed = normalizeCloudflareModelSearchPreviewItem(item());
  assert.equal(parsed.observedId, '550e8400-e29b-41d4-a716-446655440000');
  assert.equal(parsed.name, '@cf/vendor/model-example');
  assert.equal(parsed.sourceIdObserved, 1);
  assert.equal(parsed.taskName, 'Text Generation');
  assert.deepEqual(parsed.propertyIds, ['context_window', 'price', 'reasoning_effort']);
  assert.equal(Object.hasOwn(parsed, 'billingTier'), false);
  assert.equal(Object.hasOwn(parsed, 'canonicalModelId'), false);
});

test('rejects malformed or incomplete observed model items', () => {
  assert.throws(() => normalizeCloudflareModelSearchPreviewItem({ ...item(), source: '1' }), /cloudflare_model_search_item_source_invalid/);
  assert.throws(() => normalizeCloudflareModelSearchPreviewItem({ ...item(), name: 7 }), /cloudflare_model_search_item_name_invalid/);
  assert.throws(() => normalizeCloudflareModelSearchPreviewItem({ ...item(), task: null }), /cloudflare_model_search_task_invalid/);
  assert.throws(() => normalizeCloudflareModelSearchPreviewItem({ ...item(), created_at: 'not-a-date' }), /cloudflare_model_search_created_at_invalid/);
  assert.throws(() => normalizeCloudflareModelSearchPreviewItem({ ...item(), properties: [{ property_id: 'x' }] }), /cloudflare_model_search_properties_invalid/);
});

test('rejects an oversized Cloudflare messages metadata array', async () => {
  await assert.rejects(() => fetchCloudflareModelSearchPreview({
    accountId: ACCOUNT,
    apiToken: TOKEN,
    fetchImpl: async () => response({
      ...envelope([]),
      messages: Array.from({ length: 101 }, () => ({ code: 1000, message: 'information' }))
    })
  }), /cloudflare_model_search_envelope_invalid/);
});

test('paginates using the fixed HTTPS account endpoint and stops only after a valid empty page', async () => {
  const requests = [];
  const result = await fetchCloudflareModelSearchPreview({
    accountId: ACCOUNT,
    apiToken: TOKEN,
    fetchImpl: async (url, init) => {
      requests.push({ url: new URL(url), init });
      const page = Number(new URL(url).searchParams.get('page'));
      return response(envelope(page === 1 ? [item()] : []));
    }
  });
  assert.equal(result.status, 'observed');
  assert.equal(result.paginationComplete, true);
  assert.equal(result.pagesFetched, 2);
  assert.equal(result.totalObserved, 1);
  assert.equal(result.persisted, false);
  assert.equal(result.canonicalIdentityVerified, false);
  assert.equal(result.modelScopeVerified, false);
  assert.equal(result.entitlementOrBillingInferred, false);
  assert.equal(requests[0].url.origin, 'https://api.cloudflare.com');
  assert.equal(requests[0].url.pathname, `/client/v4/accounts/${ACCOUNT}/ai/models/search`);
  assert.equal(requests[0].url.searchParams.get('page'), '1');
  assert.equal(requests[0].url.searchParams.get('per_page'), '100');
  assert.equal(requests[0].url.searchParams.has('format'), false);
  assert.equal(requests[0].init.headers.Authorization, `Bearer ${TOKEN}`);
  assert.equal(requests[0].init.redirect, 'error');
  assert.equal(requests[0].init.cache, 'no-store');
  assert.equal(JSON.stringify(result).includes(TOKEN), false);
  assert.equal(JSON.stringify(result).includes(ACCOUNT), false);
});

test('accepts structured Cloudflare messages without exposing message contents in the preview', async () => {
  const result = await fetchCloudflareModelSearchPreview({
    accountId: ACCOUNT,
    apiToken: TOKEN,
    fetchImpl: async (url) => {
      const page = Number(new URL(url).searchParams.get('page'));
      return response({
        ...envelope(page === 1 ? [item()] : []),
        messages: [{ code: 1000, message: 'Informational provider metadata' }]
      });
    }
  });
  assert.equal(result.status, 'observed');
  assert.equal(result.paginationComplete, true);
  assert.equal(result.totalObserved, 1);
  assert.equal(JSON.stringify(result).includes('Informational provider metadata'), false);
});

test('returns partial rather than complete when the page safety bound is reached', async () => {
  let calls = 0;
  const result = await fetchCloudflareModelSearchPreview({
    accountId: ACCOUNT,
    apiToken: TOKEN,
    maxPages: 1,
    fetchImpl: async () => { calls += 1; return response(envelope([item()])); }
  });
  assert.equal(calls, 1);
  assert.equal(result.status, 'partial');
  assert.equal(result.paginationComplete, false);
  assert.equal(result.partialReason, 'page_limit');
  assert.equal(result.persisted, false);
});

test('does not fetch more than the record safety cap and reports a partial catalog', async () => {
  const requestedPages = [];
  const result = await fetchCloudflareModelSearchPreview({
    accountId: ACCOUNT,
    apiToken: TOKEN,
    maxRecords: 1,
    now: (() => { let value = 0; return () => value++; })(),
    fetchImpl: async (url) => {
      const parsed = new URL(url);
      requestedPages.push({ page: parsed.searchParams.get('page'), perPage: parsed.searchParams.get('per_page') });
      return response(envelope([item()]));
    }
  });
  assert.equal(result.status, 'partial');
  assert.equal(result.partialReason, 'record_limit');
  assert.equal(result.totalObserved, 1);
  assert.deepEqual(requestedPages, [{ page: '1', perPage: '1' }]);
});

test('does not make a request after the time budget is exhausted', async () => {
  let calls = 0;
  let time = 0;
  const result = await fetchCloudflareModelSearchPreview({
    accountId: ACCOUNT,
    apiToken: TOKEN,
    maxDurationMs: 1000,
    now: () => time,
    fetchImpl: async () => { calls += 1; time = 1001; return response(envelope([item()])); }
  });
  assert.equal(calls, 1);
  assert.equal(result.status, 'partial');
  assert.equal(result.partialReason, 'time_limit');
});

test('enforces response-byte and JSON content-type limits', async () => {
  await assert.rejects(() => fetchCloudflareModelSearchPreview({
    accountId: ACCOUNT,
    apiToken: TOKEN,
    maxBytes: 1024,
    fetchImpl: async () => response(envelope([item({ description: 'x'.repeat(3000) })]))
  }), /cloudflare_model_search_response_too_large/);

  await assert.rejects(() => fetchCloudflareModelSearchPreview({
    accountId: ACCOUNT,
    apiToken: TOKEN,
    fetchImpl: async () => new Response('not json', { status: 200, headers: { 'Content-Type': 'text/plain' } })
  }), /cloudflare_model_search_content_type_invalid/);
});

test('rejects non-success envelopes and provider authentication failures without exposing response bodies', async () => {
  await assert.rejects(() => fetchCloudflareModelSearchPreview({
    accountId: ACCOUNT, apiToken: TOKEN,
    fetchImpl: async () => response({ success: false, errors: [{ message: 'private detail' }], messages: [], result: [] })
  }), /cloudflare_model_search_envelope_invalid/);
  await assert.rejects(() => fetchCloudflareModelSearchPreview({
    accountId: ACCOUNT, apiToken: TOKEN,
    fetchImpl: async () => new Response('secret provider payload', { status: 403, headers: { 'Content-Type': 'text/plain' } })
  }), /cloudflare_model_search_auth_failed/);
});
