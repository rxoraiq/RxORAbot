const MAX_PROVIDER_MODEL_RECORDS = 5000;
const MAX_PROVIDER_CATALOG_BYTES = 2 * 1024 * 1024;

const PROVIDER_MODEL_ENDPOINTS = Object.freeze({
  openai: 'https://api.openai.com/v1/models',
  groq: 'https://api.groq.com/openai/v1/models',
  deepseek: 'https://api.deepseek.com/models',
  mistral: 'https://api.mistral.ai/v1/models',
  together: 'https://api.together.ai/v1/models'
});

const MODEL_MODALITIES = new Set([
  'text', 'image', 'audio', 'video', 'document', 'pdf', 'file', 'embedding', 'speech', 'transcription', 'rerank', 'decisions'
]);

const MISTRAL_CAPABILITY_MAP = Object.freeze({
  completion_chat: 'textChat',
  function_calling: 'functionCalling',
  reasoning: 'reasoning',
  vision: 'vision',
  embedding: 'embeddings',
  ocr: 'ocr'
});

const TOGETHER_MODEL_TYPES = new Set([
  'chat', 'language', 'code', 'image', 'embedding', 'moderation', 'rerank'
]);
const TOGETHER_TYPE_CAPABILITIES = Object.freeze({
  chat: ['textChat'],
  language: [],
  code: ['coding'],
  image: [],
  embedding: ['embeddings'],
  moderation: [],
  rerank: ['reranking']
});

function fail(code) {
  throw new Error(code);
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validateApiKey(apiKey) {
  if (
    typeof apiKey !== 'string' ||
    apiKey.length < 8 ||
    apiKey.length > 1024 ||
    /[\r\n]/.test(apiKey)
  ) {
    fail('provider_model_api_key_invalid');
  }
}

function normalizeNow(value) {
  const date = value instanceof Date
    ? new Date(value.getTime())
    : new Date(value === undefined ? Date.now() : value);

  if (!Number.isFinite(date.getTime())) {
    fail('provider_model_timestamp_invalid');
  }

  return date.toISOString();
}

function validateModelId(value) {
  if (
    typeof value !== 'string' ||
    !value ||
    value.length > 160 ||
    value.trim() !== value ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    fail('provider_model_identity_invalid');
  }

  return value;
}

function normalizeDisplayName(value, modelId) {
  if (value === undefined || value === null || value === '') return modelId;

  if (
    typeof value !== 'string' ||
    value.length > 160 ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    fail('provider_model_display_name_invalid');
  }

  return value.trim() || modelId;
}

function normalizeContextLength(value) {
  if (value === undefined || value === null) return null;

  if (
    !Number.isSafeInteger(value) ||
    value <= 0 ||
    value > 10_000_000
  ) {
    fail('provider_model_context_length_invalid');
  }

  return value;
}

function normalizeModalities(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 32) {
    fail('provider_model_modalities_invalid');
  }

  const result = new Set();

  for (const modality of value) {
    if (typeof modality !== 'string') {
      fail('provider_model_modalities_invalid');
    }

    const canonical = modality === 'embeddings' ? 'embedding' : modality;
    if (MODEL_MODALITIES.has(canonical)) result.add(canonical);
  }

  if (result.size > 16) fail('provider_model_modalities_invalid');

  return [...result].sort();
}

function normalizeMistralCapabilities(model) {
  const source = isObject(model.capabilities) ? model.capabilities : model;
  const capabilities = new Set();

  for (const [sourceName, targetName] of Object.entries(MISTRAL_CAPABILITY_MAP)) {
    if (source[sourceName] === true) capabilities.add(targetName);
  }

  return [...capabilities].sort();
}

function normalizeOpenAIStatus(model, now) {
  const shutdownDate = model.shutdown_date;

  if (shutdownDate === undefined || shutdownDate === null) return 'active';

  if (
    typeof shutdownDate !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(shutdownDate)
  ) {
    fail('provider_model_shutdown_date_invalid');
  }

  const parsed = new Date(`${shutdownDate}T00:00:00.000Z`);

  if (
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== shutdownDate
  ) {
    fail('provider_model_shutdown_date_invalid');
  }

  return shutdownDate <= now.slice(0, 10) ? 'disabled' : 'deprecated';
}

function normalizeMistralStatus(model, now) {
  const deprecation = model.deprecation;

  if (deprecation === undefined || deprecation === null) return 'active';

  if (typeof deprecation !== 'string' || !Number.isFinite(Date.parse(deprecation))) {
    fail('provider_model_deprecation_invalid');
  }

  return Date.parse(deprecation) <= Date.parse(now)
    ? 'disabled'
    : 'deprecated';
}

function validateListPayload(provider, payload) {
  if (provider === 'together') {
    if (!Array.isArray(payload)) fail('provider_model_catalog_schema_invalid');
    if (payload.length > MAX_PROVIDER_MODEL_RECORDS) {
      fail('provider_model_catalog_limit_exceeded');
    }
    // Together documents a single array response; no continuation protocol is documented.
    return payload;
  }

  if (
    !isObject(payload) ||
    payload.object !== 'list' ||
    !Array.isArray(payload.data)
  ) {
    fail('provider_model_catalog_schema_invalid');
  }

  if (payload.data.length > MAX_PROVIDER_MODEL_RECORDS) {
    fail('provider_model_catalog_limit_exceeded');
  }

  // These adapters currently have no documented continuation protocol.
  // Never claim a complete catalog when a provider signals more pages.
  if (
    payload.has_more === true ||
    (payload.next !== undefined && payload.next !== null) ||
    (payload.next_cursor !== undefined && payload.next_cursor !== null)
  ) {
    fail('provider_model_pagination_unsupported');
  }

  return payload.data;
}

function classifyModel(provider, model) {
  if (provider === 'groq') {
    if (typeof model.owned_by !== 'string' || !model.owned_by.trim()) {
      fail('provider_model_owner_invalid');
    }

    // Groq customer LoRA models use ft: IDs and must not enter the provider-global catalog.
    if (model.id.startsWith('ft:')) return 'account_specific';
  }

  if (provider === 'openai') {
    if (typeof model.owned_by !== 'string' || !model.owned_by) {
      fail('provider_model_owner_invalid');
    }

    // Organization-owned and fine-tuned models are not provider-global.
    if (model.owned_by !== 'openai' || model.id.startsWith('ft:')) {
      return 'account_specific';
    }
  }

  if (provider === 'deepseek') {
    if (typeof model.owned_by !== 'string' || !model.owned_by) {
      fail('provider_model_owner_invalid');
    }

    if (model.owned_by !== 'deepseek') return 'account_specific';
  }

  if (provider === 'mistral') {
    if (model.owned_by !== undefined &&
        (typeof model.owned_by !== 'string' || !model.owned_by)) {
      fail('provider_model_owner_invalid');
    }

    const modelType = String(model.type ?? model.TYPE ?? 'base').toLowerCase();

    if (
      modelType !== 'base' ||
      model.internal === true ||
      model.archived === true ||
      Object.hasOwn(model, 'root') ||
      Object.hasOwn(model, 'job') ||
      (model.owned_by !== undefined && model.owned_by !== 'mistralai')
    ) {
      return 'account_specific';
    }
  }

  return 'provider_global';
}

function normalizeOne(provider, model, observedAt) {
  if (!isObject(model)) fail('provider_model_entry_invalid');

  const providerModelId = validateModelId(model.id);

  if (
    model.object !== undefined &&
    model.object !== 'model'
  ) {
    fail('provider_model_entry_invalid');
  }

  const classification = classifyModel(provider, model);

  if (classification !== 'provider_global') {
    return null;
  }

  let contextLength = null;
  let inputModalities = [];
  let outputModalities = [];
  let declaredCapabilities = [];
  let modelLifecycleStatus = 'active';
  let lifecycleStatusObserved = false;

  if (provider === 'groq') {
    contextLength = normalizeContextLength(model.context_window);

    if (model.active !== undefined && typeof model.active !== 'boolean') {
      fail('provider_model_status_invalid');
    }

    modelLifecycleStatus = model.active === false ? 'disabled' : 'active';
    lifecycleStatusObserved = Object.hasOwn(model, 'active');
  }

  if (provider === 'deepseek') {
    contextLength = normalizeContextLength(model.context_window);
    inputModalities = normalizeModalities(model.input_modalities);
    outputModalities = normalizeModalities(model.output_modalities);

    if (inputModalities.includes('image')) {
      declaredCapabilities = ['vision'];
    }
  }

  if (provider === 'mistral') {
    contextLength = normalizeContextLength(model.max_context_length);
    declaredCapabilities = normalizeMistralCapabilities(model);
    modelLifecycleStatus = normalizeMistralStatus(model, observedAt);
    lifecycleStatusObserved = Object.hasOwn(model, 'deprecation');
  }

  if (provider === 'openai') {
    modelLifecycleStatus = normalizeOpenAIStatus(model, observedAt);
    lifecycleStatusObserved = Object.hasOwn(model, 'shutdown_date');
  }

  if (provider === 'together') {
    // The official schema requires object='model', created and a documented type enum.
    if (model.object !== 'model') fail('provider_model_entry_invalid');
    if (!Number.isSafeInteger(model.created) || model.created < 0) {
      fail('provider_model_created_invalid');
    }
    if (typeof model.type !== 'string' || !TOGETHER_MODEL_TYPES.has(model.type)) {
      fail('provider_model_type_invalid');
    }
    if (model.organization !== undefined &&
        (typeof model.organization !== 'string' || model.organization.length > 160 ||
         /[\u0000-\u001f\u007f]/.test(model.organization))) {
      fail('provider_model_organization_invalid');
    }
    contextLength = normalizeContextLength(model.context_length);
    declaredCapabilities = [...TOGETHER_TYPE_CAPABILITIES[model.type]];
    // Pricing is deliberately not normalized into billing evidence in this phase.
  }

  return {
    provider,
    providerModelId,
    displayName: normalizeDisplayName(provider === 'together' ? model.display_name : model.name, providerModelId),
    discoverySource: 'provider_api',
    catalogVersion: provider === 'together' ? 'together-models-api-v1' : 'rxora-adapter-v1',
    contextLength,
    inputModalities,
    outputModalities,
    declaredCapabilities,
    capabilityEvidenceRefs: [],
    publicPricingEvidence: [],
    modelLifecycleStatus,
    lifecycleStatusObserved,
    firstDiscoveredAt: observedAt,
    lastDiscoveredAt: observedAt
  };
}

export function createProviderModelListRequest(provider, apiKey, options = {}) {
  const endpoint = PROVIDER_MODEL_ENDPOINTS[provider];

  if (!endpoint) fail('provider_model_provider_unsupported');
  validateApiKey(apiKey);

  const init = {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: 'application/json'
    },
    redirect: 'error',
    cache: 'no-store'
  };

  if (options.signal !== undefined) init.signal = options.signal;

  return new Request(endpoint, init);
}

export async function readProviderModelListResponse(
  response,
  { maxBytes = MAX_PROVIDER_CATALOG_BYTES } = {}
) {
  if (!(response instanceof Response)) {
    fail('provider_model_response_invalid');
  }

  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 ||
      maxBytes > MAX_PROVIDER_CATALOG_BYTES) {
    fail('provider_model_response_limit_invalid');
  }

  const contentType = response.headers.get('Content-Type') || '';

  if (!/^application\/(?:[a-z0-9.+-]+\+)?json(?:\s*;|$)/i.test(contentType)) {
    await response.body?.cancel().catch(() => {});
    fail('provider_model_response_content_type_invalid');
  }

  const declaredLength = response.headers.get('Content-Length');

  if (declaredLength !== null) {
    if (!/^\d+$/.test(declaredLength)) {
      await response.body?.cancel().catch(() => {});
      fail('provider_model_response_length_invalid');
    }

    if (Number(declaredLength) > maxBytes) {
      await response.body?.cancel().catch(() => {});
      fail('provider_model_response_too_large');
    }
  }

  const reader = response.body?.getReader();

  if (!reader) fail('provider_model_response_invalid');

  const chunks = [];
  let total = 0;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      total += value.byteLength;

      if (total > maxBytes) {
        await reader.cancel();
        fail('provider_model_response_too_large');
      }

      chunks.push(value);
    }
  } catch (error) {
    try { await reader.cancel(); } catch {}
    if (error?.message === 'provider_model_response_too_large') throw error;
    fail('provider_model_response_read_failed');
  }

  const merged = new Uint8Array(total);
  let offset = 0;

  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let text;

  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(merged);
  } catch {
    fail('provider_model_response_encoding_invalid');
  }

  try {
    return JSON.parse(text);
  } catch {
    fail('provider_model_response_invalid_json');
  }
}

export function normalizeProviderModelList(provider, payload, options = {}) {
  if (!Object.hasOwn(PROVIDER_MODEL_ENDPOINTS, provider)) {
    fail('provider_model_provider_unsupported');
  }

  const observedAt = normalizeNow(options.now);
  const entries = validateListPayload(provider, payload);
  const seen = new Set();
  const models = [];
  let skippedAccountSpecific = 0;

  for (const entry of entries) {
    if (!isObject(entry)) fail('provider_model_entry_invalid');

    const id = validateModelId(entry.id);

    if (seen.has(id)) fail('provider_model_duplicate_identity');
    seen.add(id);

    const normalized = normalizeOne(provider, entry, observedAt);

    if (normalized) {
      models.push(normalized);
    } else {
      skippedAccountSpecific += 1;
    }
  }

  return {
    provider,
    models,
    skippedAccountSpecific,
    pagination: {
      mode: 'none',
      nextCursor: null,
      complete: true
    },
    accessObservation: provider === 'together' ? null : {
      scope: 'providerConnection',
      availability: 'available',
      accessSource: 'provider_api',
      observedAt
    }
  };
}

export async function fetchProviderModelCatalog(
  provider,
  apiKey,
  options = {}
) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;

  if (typeof fetchImpl !== 'function') {
    fail('provider_model_fetch_unavailable');
  }

  let signal = options.signal;

  if (
    signal === undefined &&
    typeof AbortSignal !== 'undefined' &&
    typeof AbortSignal.timeout === 'function'
  ) {
    signal = AbortSignal.timeout(20_000);
  }

  const request = createProviderModelListRequest(provider, apiKey, { signal });

  let response;

  try {
    response = await fetchImpl(request);
  } catch {
    fail('provider_model_request_failed');
  }

  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    fail('provider_model_http_error');
  }

  const payload = await readProviderModelListResponse(response, {
    maxBytes: options.maxBytes ?? MAX_PROVIDER_CATALOG_BYTES
  });

  return normalizeProviderModelList(provider, payload, {
    now: options.now
  });
}

export const PROVIDER_MODEL_DISCOVERY_LIMITS = Object.freeze({
  maxRecords: MAX_PROVIDER_MODEL_RECORDS,
  maxResponseBytes: MAX_PROVIDER_CATALOG_BYTES,
  perProviderTimeoutMs: 20_000,
  paginationMode: 'none'
});
