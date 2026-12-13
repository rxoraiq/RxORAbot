import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createProviderModelListRequest,
  readProviderModelListResponse,
  normalizeProviderModelList,
  fetchProviderModelCatalog,
  PROVIDER_MODEL_DISCOVERY_LIMITS
} from '../cloudflare/ai-gateway/src/provider-model-discovery.js';

const NOW = '2026-12-13T12:00:00.000Z';

function list(data, extra = {}) {
  return { object: 'list', data, ...extra };
}

test('provider model adapters use only fixed HTTPS endpoints and bearer authentication', () => {
  const expected = {
    openai: 'https://api.openai.com/v1/models',
    groq: 'https://api.groq.com/openai/v1/models',
    deepseek: 'https://api.deepseek.com/models',
    mistral: 'https://api.mistral.ai/v1/models',
    together: 'https://api.together.ai/v1/models'
  };

  for (const [provider, endpoint] of Object.entries(expected)) {
    const request = createProviderModelListRequest(provider, 'test-api-key-123');

    assert.equal(request.url, endpoint);
    assert.equal(request.method, 'GET');
    assert.equal(request.headers.get('Authorization'), 'Bearer test-api-key-123');
    assert.equal(request.headers.get('Accept'), 'application/json');
    assert.equal(request.redirect, 'error');
    assert.equal(request.cache, 'no-store');
  }
});

test('Together normalizes the documented array response as provider-global metadata only', () => {
  const result = normalizeProviderModelList('together', [
    {
      id: 'Qwen/Qwen-Example', object: 'model', created: 1692896905, type: 'chat',
      display_name: 'Qwen Example', organization: 'Qwen', context_length: 32768,
      pricing: { input: 0.3, output: 0.3 }
    },
    {
      id: 'vendor/Embedding-Example', object: 'model', created: 1692896906, type: 'embedding',
      context_length: 8192, pricing: { input: 0, output: 0 }
    }
  ], { now: NOW });

  assert.equal(result.models.length, 2);
  assert.equal(result.models[0].displayName, 'Qwen Example');
  assert.equal(result.models[0].contextLength, 32768);
  assert.deepEqual(result.models[0].declaredCapabilities, ['textChat']);
  assert.equal(result.models[1].displayName, 'vendor/Embedding-Example');
  assert.deepEqual(result.models[1].declaredCapabilities, ['embeddings']);
  assert.ok(result.models.every((model) => model.discoverySource === 'provider_api'));
  assert.ok(result.models.every((model) => model.catalogVersion === 'together-models-api-v1'));
  assert.ok(result.models.every((model) => model.publicPricingEvidence.length === 0));
  assert.equal(result.accessObservation, null);
  assert.deepEqual(result.pagination, { mode: 'none', nextCursor: null, complete: true });
});

test('Together rejects unsupported response shapes, model types, malformed required fields and duplicate IDs', () => {
  assert.throws(() => normalizeProviderModelList('together', { object: 'list', data: [] }), /provider_model_catalog_schema_invalid/);
  assert.throws(() => normalizeProviderModelList('together', [{ id: 'missing-object', created: 1, type: 'chat' }]), /provider_model_entry_invalid/);
  assert.throws(() => normalizeProviderModelList('together', [{ id: 'x', object: 'model', created: 1, type: 'unknown' }]), /provider_model_type_invalid/);
  assert.throws(() => normalizeProviderModelList('together', [{ id: 'x', object: 'model', created: -1, type: 'chat' }]), /provider_model_created_invalid/);
  assert.throws(() => normalizeProviderModelList('together', [{ id: 'x', object: 'model', created: 1, type: 'chat', organization: 42 }]), /provider_model_organization_invalid/);
  assert.throws(() => normalizeProviderModelList('together', [
    { id: 'duplicate', object: 'model', created: 1, type: 'chat' },
    { id: 'duplicate', object: 'model', created: 2, type: 'chat' }
  ]), /provider_model_duplicate_identity/);
});

test('provider requests reject unsupported providers and unsafe API keys', () => {
  assert.throws(
    () => createProviderModelListRequest('unknown', 'test-api-key-123'),
    /provider_model_provider_unsupported/
  );
  assert.throws(
    () => createProviderModelListRequest('openai', 'short'),
    /provider_model_api_key_invalid/
  );
  assert.throws(
    () => createProviderModelListRequest('openai', 'valid-key-123\nInjected: true'),
    /provider_model_api_key_invalid/
  );
});

test('OpenAI imports provider-owned models and excludes organization-owned models', () => {
  const result = normalizeProviderModelList('openai', list([
    { id: 'gpt-public-model', object: 'model', owned_by: 'openai', shutdown_date: null },
    { id: 'organization-private-model', object: 'model', owned_by: 'organization-owner' },
    { id: 'ft:private-model', object: 'model', owned_by: 'openai' }
  ]), { now: NOW });

  assert.equal(result.models.length, 1);
  assert.equal(result.models[0].providerModelId, 'gpt-public-model');
  assert.equal(result.models[0].displayName, 'gpt-public-model');
  assert.equal(result.models[0].contextLength, null);
  assert.deepEqual(result.models[0].inputModalities, []);
  assert.equal(result.skippedAccountSpecific, 2);
});

test('OpenAI shutdown dates produce explicit lifecycle states', () => {
  const result = normalizeProviderModelList('openai', list([
    { id: 'current-model', owned_by: 'openai', shutdown_date: null },
    { id: 'future-shutdown', owned_by: 'openai', shutdown_date: '2027-01-15' },
    { id: 'past-shutdown', owned_by: 'openai', shutdown_date: '2026-12-12' }
  ]), { now: NOW });

  assert.deepEqual(
    result.models.map((model) => model.modelLifecycleStatus),
    ['active', 'deprecated', 'disabled']
  );
});

test('Groq excludes customer-specific LoRA fine-tuned models from the provider-global catalog', () => {
  const result = normalizeProviderModelList('groq', list([
    {
      id: 'llama-3.1-8b-instant', object: 'model', owned_by: 'Meta', active: true,
      context_window: 131072
    },
    {
      id: 'ft:llama-3.1-8b-instant:org_01hqed9y3fexcrngzqm9qh6ya9/my-lora-adapter',
      object: 'model', owned_by: 'Meta', active: true, context_window: 131072
    }
  ]), { now: NOW });

  assert.equal(result.models.length, 1);
  assert.equal(result.models[0].providerModelId, 'llama-3.1-8b-instant');
  assert.equal(result.skippedAccountSpecific, 1);
});

test('Groq rejects model entries with missing or ambiguous owner metadata', () => {
  assert.throws(
    () => normalizeProviderModelList('groq', list([
      { id: 'ownerless-model', active: true }
    ]), { now: NOW }),
    /provider_model_owner_invalid/
  );
});

test('Groq maps context metadata and explicit active state without inventing modalities', () => {
  const result = normalizeProviderModelList('groq', list([
    {
      id: 'llama-example',
      object: 'model',
      owned_by: 'Meta',
      active: true,
      context_window: 131072
    },
    {
      id: 'archived-example',
      object: 'model',
      owned_by: 'Meta',
      active: false,
      context_window: 8192
    }
  ]), { now: NOW });

  assert.equal(result.models[0].contextLength, 131072);
  assert.equal(result.models[0].modelLifecycleStatus, 'active');
  assert.deepEqual(result.models[0].inputModalities, []);
  assert.equal(result.models[1].modelLifecycleStatus, 'disabled');
});

test('DeepSeek uses its root models endpoint and maps only declared metadata', () => {
  const result = normalizeProviderModelList('deepseek', list([
    {
      id: 'deepseek-flash',
      object: 'model',
      owned_by: 'deepseek',
      name: 'DeepSeek Flash',
      context_window: 1048576,
      max_output_tokens: 393216,
      input_modalities: ['text', 'image'],
      output_modalities: ['text'],
      effort: { supported_levels: ['low', 'high'] }
    }
  ]), { now: NOW });

  const model = result.models[0];

  assert.equal(model.displayName, 'DeepSeek Flash');
  assert.equal(model.contextLength, 1048576);
  assert.deepEqual(model.inputModalities, ['image', 'text']);
  assert.deepEqual(model.outputModalities, ['text']);
  assert.deepEqual(model.declaredCapabilities, ['vision']);
  assert.deepEqual(model.publicPricingEvidence, []);
});

test('DeepSeek excludes models not owned by the provider', () => {
  const result = normalizeProviderModelList('deepseek', list([
    { id: 'provider-model', owned_by: 'deepseek' },
    { id: 'private-model', owned_by: 'customer-workspace' }
  ]), { now: NOW });

  assert.equal(result.models.length, 1);
  assert.equal(result.skippedAccountSpecific, 1);
});

test('Mistral maps documented capabilities and context length for base models', () => {
  const result = normalizeProviderModelList('mistral', list([
    {
      id: 'mistral-base',
      object: 'model',
      type: 'base',
      owned_by: 'mistralai',
      name: 'Mistral Base',
      max_context_length: 32768,
      completion_chat: true,
      function_calling: true,
      reasoning: true,
      vision: true,
      embedding: false,
      ocr: true
    }
  ]), { now: NOW });

  const model = result.models[0];

  assert.equal(model.displayName, 'Mistral Base');
  assert.equal(model.contextLength, 32768);
  assert.deepEqual(model.declaredCapabilities, [
    'functionCalling', 'ocr', 'reasoning', 'textChat', 'vision'
  ]);
});

test('Mistral excludes fine-tuned, internal, archived and non-provider-owned entries', () => {
  const result = normalizeProviderModelList('mistral', list([
    { id: 'base', type: 'base', owned_by: 'mistralai' },
    { id: 'fine-tuned', type: 'fine-tuned', owned_by: 'mistralai', root: 'base', job: 'job-1' },
    { id: 'private', type: 'base', owned_by: 'mistralai', internal: true },
    { id: 'archived', type: 'base', owned_by: 'mistralai', archived: true },
    { id: 'other-owner', type: 'base', owned_by: 'customer-workspace' }
  ]), { now: NOW });

  assert.equal(result.models.length, 1);
  assert.equal(result.models[0].providerModelId, 'base');
  assert.equal(result.skippedAccountSpecific, 4);
});

test('normalization never infers free entitlement, quota, test success or pricing', () => {
  const result = normalizeProviderModelList('groq', list([
    { id: 'model-a', owned_by: 'Meta', active: true }
  ]), { now: NOW });

  const model = result.models[0];

  assert.equal(model.discoverySource, 'provider_api');
  assert.deepEqual(model.publicPricingEvidence, []);
  assert.deepEqual(model.capabilityEvidenceRefs, []);
  assert.equal(Object.hasOwn(model, 'entitlementStatus'), false);
  assert.equal(Object.hasOwn(model, 'lastTest'), false);
  assert.equal(Object.hasOwn(model, 'quota'), false);
  assert.deepEqual(result.accessObservation, {
    scope: 'providerConnection',
    availability: 'available',
    accessSource: 'provider_api',
    observedAt: NOW
  });
});

test('normalization rejects malformed catalogs, invalid identities and duplicate identities', () => {
  assert.throws(
    () => normalizeProviderModelList('groq', { data: [] }, { now: NOW }),
    /provider_model_catalog_schema_invalid/
  );

  assert.throws(
    () => normalizeProviderModelList('groq', list([{ id: 'bad\nid', owned_by: 'Meta' }]), { now: NOW }),
    /provider_model_identity_invalid/
  );

  assert.throws(
    () => normalizeProviderModelList('groq', list([
      { id: 'duplicate', owned_by: 'Meta' },
      { id: 'duplicate', owned_by: 'Meta' }
    ]), { now: NOW }),
    /provider_model_duplicate_identity/
  );
});

test('normalization rejects undocumented pagination rather than claiming completeness', () => {
  assert.throws(
    () => normalizeProviderModelList('groq', list([], { has_more: true }), { now: NOW }),
    /provider_model_pagination_unsupported/
  );

  const result = normalizeProviderModelList('groq', list([]), { now: NOW });

  assert.deepEqual(result.pagination, {
    mode: 'none',
    nextCursor: null,
    complete: true
  });
});

test('provider response reader enforces JSON content type and byte limits', async () => {
  const valid = new Response(JSON.stringify(list([])), {
    headers: { 'Content-Type': 'application/json' }
  });

  assert.deepEqual(
    await readProviderModelListResponse(valid),
    list([])
  );

  const wrongType = new Response('{}', {
    headers: { 'Content-Type': 'text/plain' }
  });

  await assert.rejects(
    readProviderModelListResponse(wrongType),
    /provider_model_response_content_type_invalid/
  );

  const tooLarge = new Response(JSON.stringify(list([{ id: 'long-model-name' }])), {
    headers: { 'Content-Type': 'application/json' }
  });

  await assert.rejects(
    readProviderModelListResponse(tooLarge, { maxBytes: 8 }),
    /provider_model_response_too_large/
  );
});

test('provider response reader rejects malformed JSON', async () => {
  const response = new Response('{not-json', {
    headers: { 'Content-Type': 'application/json' }
  });

  await assert.rejects(
    readProviderModelListResponse(response),
    /provider_model_response_invalid_json/
  );
});

test('Together fetch uses the exact official model endpoint and does not infer account-level access', async () => {
  let capturedRequest;
  const result = await fetchProviderModelCatalog('together', 'test-together-key-123', {
    now: NOW,
    fetchImpl: async (request) => {
      capturedRequest = request;
      return new Response(JSON.stringify([
        { id: 'Qwen/Qwen-Example', object: 'model', created: 1692896905, type: 'chat', display_name: 'Qwen Example' }
      ]), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
  });
  assert.equal(capturedRequest.url, 'https://api.together.ai/v1/models');
  assert.equal(capturedRequest.method, 'GET');
  assert.equal(capturedRequest.headers.get('Authorization'), 'Bearer test-together-key-123');
  assert.equal(capturedRequest.redirect, 'error');
  assert.equal(capturedRequest.cache, 'no-store');
  assert.equal(result.models[0].providerModelId, 'Qwen/Qwen-Example');
  assert.equal(result.accessObservation, null);
});

test('fetch adapter uses fixed endpoint and never exposes provider credentials in errors', async () => {
  let capturedRequest;

  const result = await fetchProviderModelCatalog('groq', 'secret-test-key-123', {
    now: NOW,
    fetchImpl: async (request) => {
      capturedRequest = request;

      return new Response(JSON.stringify(list([
        { id: 'groq-model', owned_by: 'Meta', active: true }
      ])), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }
  });

  assert.equal(capturedRequest.url, 'https://api.groq.com/openai/v1/models');
  assert.equal(
    capturedRequest.headers.get('Authorization'),
    'Bearer secret-test-key-123'
  );
  assert.equal(result.models[0].providerModelId, 'groq-model');

  await assert.rejects(
    fetchProviderModelCatalog('groq', 'secret-test-key-123', {
      fetchImpl: async () => new Response('denied', { status: 403 })
    }),
    (error) => {
      assert.equal(error.message, 'provider_model_http_error');
      assert.equal(error.message.includes('secret-test-key-123'), false);
      return true;
    }
  );
});

test('provider catalog fetch fails closed without retries for auth, rate-limit, server and network errors', async () => {
  for (const status of [401, 403, 429, 500, 503]) {
    let calls = 0;
    await assert.rejects(
      fetchProviderModelCatalog('groq', 'secret-provider-key-123', {
        fetchImpl: async () => {
          calls += 1;
          return new Response('provider-secret-body', { status });
        }
      }),
      (error) => {
        assert.equal(error.message, 'provider_model_http_error');
        assert.equal(error.message.includes('secret-provider-key-123'), false);
        assert.equal(error.message.includes('provider-secret-body'), false);
        return true;
      }
    );
    assert.equal(calls, 1);
  }

  let networkCalls = 0;
  await assert.rejects(
    fetchProviderModelCatalog('groq', 'secret-provider-key-123', {
      fetchImpl: async () => {
        networkCalls += 1;
        throw new Error('secret-provider-key-123 network detail');
      }
    }),
    (error) => {
      assert.equal(error.message, 'provider_model_request_failed');
      assert.equal(error.message.includes('secret-provider-key-123'), false);
      return true;
    }
  );
  assert.equal(networkCalls, 1);
});

test('provider catalog fetch forwards abort cancellation and sanitizes abort failures', async () => {
  const controller = new AbortController();
  let capturedSignal;

  await assert.rejects(
    fetchProviderModelCatalog('groq', 'secret-provider-key-123', {
      signal: controller.signal,
      fetchImpl: async (request) => {
        capturedSignal = request.signal;
        assert.ok(capturedSignal instanceof AbortSignal);
        assert.equal(capturedSignal.aborted, false);
        controller.abort();
        assert.equal(capturedSignal.aborted, true);
        throw new DOMException('secret-provider-key-123 aborted', 'AbortError');
      }
    }),
    (error) => {
      assert.equal(error.message, 'provider_model_request_failed');
      assert.equal(error.message.includes('secret-provider-key-123'), false);
      return true;
    }
  );
  assert.ok(capturedSignal instanceof AbortSignal);
  assert.equal(capturedSignal.aborted, true);
});

test('adapter budgets are bounded and non-paginated in this cohort', () => {
  assert.deepEqual(PROVIDER_MODEL_DISCOVERY_LIMITS, {
    maxRecords: 5000,
    maxResponseBytes: 2 * 1024 * 1024,
    perProviderTimeoutMs: 20_000,
    paginationMode: 'none'
  });
});


test('lifecycle state is marked observed only when the provider explicitly returns its signal', () => {
  const groqWithSignal = normalizeProviderModelList('groq', list([
    { id: 'groq-explicit-active', owned_by: 'Meta', active: true }
  ]), { now: NOW });
  const groqWithoutSignal = normalizeProviderModelList('groq', list([
    { id: 'groq-unknown-active', owned_by: 'Meta' }
  ]), { now: NOW });
  const deepseekWithoutSignal = normalizeProviderModelList('deepseek', list([
    { id: 'deepseek-no-status', owned_by: 'deepseek' }
  ]), { now: NOW });

  assert.equal(groqWithSignal.models[0].lifecycleStatusObserved, true);
  assert.equal(groqWithoutSignal.models[0].lifecycleStatusObserved, false);
  assert.equal(deepseekWithoutSignal.models[0].lifecycleStatusObserved, false);
  assert.equal(groqWithSignal.models[0].catalogVersion, 'rxora-adapter-v1');
});
