import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeOpenRouterPublicCatalog,
  readOpenRouterCatalogResponse,
  fetchOpenRouterPublicModelCatalog,
  OPENROUTER_PUBLIC_CATALOG_LIMITS
} from '../cloudflare/ai-gateway/src/openrouter-public-catalog.js';

const NOW = '2026-12-13T12:00:00.000Z';
const sourceModel = (index = 0, overrides = {}) => ({
  id: `google/gemma-public-test-${index}:free`,
  name: `Google Gemma Public Test ${index}`,
  context_length: 32768,
  architecture: { input_modalities: ['text','image'], output_modalities: ['text'] },
  supported_parameters: ['tools','tool_choice','reasoning','response_format'],
  pricing: { prompt: '0', completion: '0' },
  ...overrides
});

function page(data, totalCount, next = null) {
  return { data, total_count: totalCount, links: { next } };
}

test('OpenRouter requests all output modalities in fixed 200-record pages with the saved connection credential', async () => {
  let captured;
  let capturedRequest;
  const result = await fetchOpenRouterPublicModelCatalog({
    apiKey: 'test-openrouter-key-123456',
    now: NOW,
    fetchImpl: async (request) => {
      captured = new URL(request.url);
      capturedRequest = request;
      return new Response(JSON.stringify(page([sourceModel()], 1)), {
        headers: { 'Content-Type': 'application/json' }
      });
    }
  });
  assert.equal(captured.origin, 'https://openrouter.ai');
  assert.equal(captured.pathname, '/api/v1/models');
  assert.equal(captured.searchParams.get('output_modalities'), 'all');
  assert.equal(captured.searchParams.get('limit'), '200');
  assert.equal(captured.searchParams.get('offset'), '0');
  assert.equal(capturedRequest.headers.get('Authorization'), 'Bearer test-openrouter-key-123456');
  assert.equal(result.models.length, 1);
  assert.equal(result.pageCount, 1);
  assert.equal(result.totalCount, 1);
});

test('OpenRouter catalog refuses to make a request without a provider API key', async () => {
  let calls = 0;
  await assert.rejects(fetchOpenRouterPublicModelCatalog({ fetchImpl: async () => { calls += 1; return new Response('{}'); } }), /openrouter_catalog_api_key_invalid/);
  assert.equal(calls, 0);
});

test('OpenRouter paginates safely without following provider-supplied host URLs', async () => {
  const all = Array.from({ length: 201 }, (_, index) => sourceModel(index));
  const seen = [];
  const result = await fetchOpenRouterPublicModelCatalog({
    apiKey: 'test-openrouter-key-123456',
    now: NOW,
    fetchImpl: async (request) => {
      const url = new URL(request.url);
      seen.push(url);
      const offset = Number(url.searchParams.get('offset'));
      const data = all.slice(offset, offset + 200);
      const next = offset + data.length < all.length
        ? `/api/v1/models?offset=${offset + data.length}&limit=200&output_modalities=all`
        : null;
      return new Response(JSON.stringify(page(data, all.length, next)), {
        headers: { 'Content-Type': 'application/json' }
      });
    }
  });
  assert.equal(seen.length, 2);
  assert.equal(seen[0].searchParams.get('offset'), '0');
  assert.equal(seen[1].searchParams.get('offset'), '200');
  assert.equal(result.models.length, 201);
  assert.equal(result.pageCount, 2);
  assert.equal(result.totalCount, 201);
});

test('OpenRouter preserves audio, embedding, speech, transcription, rerank and decision modalities', () => {
  const result = normalizeOpenRouterPublicCatalog({ data: [sourceModel(9, {
    architecture: { input_modalities: ['text','image','audio','file'], output_modalities: ['text','audio','speech','transcription','embeddings','rerank','decisions','video'] },
    supported_parameters: ['tools','rerank']
  })] }, { now: NOW });
  const model = result.models[0];
  assert.deepEqual(model.inputModalities, ['audio','file','image','text']);
  assert.deepEqual(model.outputModalities, ['audio','decisions','embedding','rerank','speech','text','transcription','video']);
  assert.ok(model.declaredCapabilities.includes('audioInput'));
  assert.ok(model.declaredCapabilities.includes('audioOutput'));
  assert.ok(model.declaredCapabilities.includes('functionCalling'));
  assert.ok(model.declaredCapabilities.includes('reranking'));
  assert.ok(model.declaredCapabilities.includes('vision'));
});

test('normalizer preserves public metadata and zero pricing only as expiring source evidence', () => {
  const result = normalizeOpenRouterPublicCatalog({ data: [sourceModel()] }, { now: NOW });
  const model = result.models[0];
  assert.equal(model.provider, 'openrouter');
  assert.equal(model.providerModelId, 'google/gemma-public-test-0:free');
  assert.equal(model.discoverySource, 'public_catalog');
  assert.equal(model.contextLength, 32768);
  assert.deepEqual(model.inputModalities, ['image','text']);
  assert.deepEqual(model.outputModalities, ['text']);
  assert.deepEqual(model.declaredCapabilities, ['functionCalling','reasoning','structuredOutput','vision']);
  assert.equal(model.publicPricingEvidence[0].inputPrice, 0);
  assert.equal(model.publicPricingEvidence[0].outputPrice, 0);
  assert.equal(model.publicPricingEvidence[0].source, 'public_catalog');
  assert.equal(model.publicPricingEvidence[0].checkedAt, NOW);
  assert.equal(model.publicPricingEvidence[0].expiresAt, '2026-12-14T12:00:00.000Z');
  assert.equal(Object.hasOwn(model, 'entitlementStatus'), false);
  assert.equal(Object.hasOwn(model, 'billingTier'), false);
  assert.equal(Object.hasOwn(model, 'quota'), false);
  assert.equal(result.zeroPriceObservations, 1);
  assert.deepEqual(result.pagination, { mode: 'offset_limit', nextCursor: null, complete: true });
});

test('missing, malformed and negative prices do not become pricing evidence', () => {
  const result = normalizeOpenRouterPublicCatalog({ data: [
    sourceModel(1, { pricing: {} }),
    sourceModel(2, { pricing: { prompt: 'free', completion: '-1' } })
  ] }, { now: NOW });
  assert.deepEqual(result.models.map((item) => item.publicPricingEvidence), [[],[]]);
});

test('normalizer rejects malformed, duplicate, over-limit and paginated catalogs', () => {
  assert.throws(() => normalizeOpenRouterPublicCatalog({}), /openrouter_catalog_schema_invalid/);
  assert.throws(() => normalizeOpenRouterPublicCatalog({ data: [sourceModel(),sourceModel()] }, { now: NOW }), /openrouter_catalog_duplicate_model_id/);
  assert.throws(() => normalizeOpenRouterPublicCatalog({ data: [sourceModel(0, { id: 'bad model' })] }, { now: NOW }), /openrouter_catalog_model_id_invalid/);
  assert.throws(() => normalizeOpenRouterPublicCatalog({ data: Array(5001).fill(sourceModel()) }, { now: NOW }), /openrouter_catalog_limit_exceeded/);
});

test('page validator rejects unsafe links, inconsistent totals, and missing pages', async () => {
  await assert.rejects(fetchOpenRouterPublicModelCatalog({ apiKey: 'test-openrouter-key-123456', fetchImpl: async () => new Response(JSON.stringify(page(
    Array.from({ length: 200 }, (_, index) => sourceModel(index)), 201,
    'https://attacker.example/api/v1/models?offset=200&limit=200&output_modalities=all'
  )), { headers: { 'Content-Type': 'application/json' } }) }), /openrouter_catalog_next_link_invalid/);
  await assert.rejects(fetchOpenRouterPublicModelCatalog({ apiKey: 'test-openrouter-key-123456', fetchImpl: async () => new Response(JSON.stringify(page([sourceModel()], 2)), {
    headers: { 'Content-Type': 'application/json' }
  }) }), /openrouter_catalog_pagination_incomplete/);
});

test('catalog response reader enforces JSON content type and byte limits', async () => {
  const valid = new Response(JSON.stringify(page([], 0)), { headers: { 'Content-Type': 'application/json' } });
  assert.deepEqual(await readOpenRouterCatalogResponse(valid), page([], 0));
  await assert.rejects(readOpenRouterCatalogResponse(new Response('{}', { headers: { 'Content-Type': 'text/plain' } })), /openrouter_catalog_content_type_invalid/);
  const long = new Response(JSON.stringify(page([{ id: 'x'.repeat(100) }], 1)), { headers: { 'Content-Type': 'application/json' } });
  await assert.rejects(readOpenRouterCatalogResponse(long, { maxBytes: 16 }), /openrouter_catalog_response_too_large/);
});

test('fetch errors are sanitized and are not retried', async () => {
  let calls = 0;
  await assert.rejects(fetchOpenRouterPublicModelCatalog({
    apiKey: 'test-openrouter-key-123456',
    fetchImpl: async () => { calls += 1; return new Response('private response body', { status: 503 }); }
  }), (error) => {
    assert.equal(error.message, 'openrouter_catalog_http_error');
    assert.equal(error.message.includes('private'), false);
    return true;
  });
  assert.equal(calls, 1);
  await assert.rejects(fetchOpenRouterPublicModelCatalog({
    apiKey: 'test-openrouter-key-123456',
    fetchImpl: async () => { throw new Error('secret-api-key-provider-error'); }
  }), (error) => {
    assert.equal(error.message, 'openrouter_catalog_request_failed');
    assert.equal(error.message.includes('secret-api-key'), false);
    return true;
  });
});

test('OpenRouter public catalog budgets require complete all-modality pagination in bounded pages', () => {
  assert.equal(OPENROUTER_PUBLIC_CATALOG_LIMITS.maxRecords, 5000);
  assert.equal(OPENROUTER_PUBLIC_CATALOG_LIMITS.maxResponseBytes, 2 * 1024 * 1024);
  assert.equal(OPENROUTER_PUBLIC_CATALOG_LIMITS.pageSize, 200);
  assert.equal(OPENROUTER_PUBLIC_CATALOG_LIMITS.outputModalities, 'all');
  assert.equal(OPENROUTER_PUBLIC_CATALOG_LIMITS.paginationMode, 'offset_limit');
  assert.equal(OPENROUTER_PUBLIC_CATALOG_LIMITS.authentication, 'bearer');
});
