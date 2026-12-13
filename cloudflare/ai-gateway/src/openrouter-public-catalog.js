const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models';
const MAX_RECORDS = 5000;
const PAGE_SIZE = 200;
const MAX_PAGES = Math.ceil(MAX_RECORDS / PAGE_SIZE);
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 20_000;
const RUN_BUDGET_MS = 30_000;
const MODEL_MODALITIES = new Set(['text','image','audio','video','document','pdf','file','embedding','speech','transcription','rerank','decisions']);
const MODALITY_ALIASES = Object.freeze({ embeddings: 'embedding' });
const CAPABILITY_MAP = Object.freeze({
  tools: 'functionCalling',
  tool_choice: 'functionCalling',
  response_format: 'structuredOutput',
  structured_outputs: 'structuredOutput',
  reasoning: 'reasoning',
  rerank: 'reranking',
  embeddings: 'embeddings'
});

function fail(code) { throw new Error(code); }
function validateApiKey(apiKey) {
  if (typeof apiKey !== 'string' || apiKey.length < 8 || apiKey.length > 1024 || /[\r\n]/.test(apiKey)) {
    fail('openrouter_catalog_api_key_invalid');
  }
}
function isObject(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }

function normalizeTimestamp(value) {
  const date = value === undefined ? new Date() : new Date(value);
  if (!Number.isFinite(date.getTime())) fail('openrouter_catalog_timestamp_invalid');
  return date.toISOString();
}

function normalizePrice(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const raw = String(value).trim();
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(raw)) return null;
  const numeric = Number(raw);
  if (!Number.isFinite(numeric) || numeric < 0 || numeric > 1_000_000) return null;
  return numeric;
}

function normalizeStringList(value, allowed) {
  if (!Array.isArray(value)) return [];
  const normalized = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const canonical = MODALITY_ALIASES[item] || item;
    if (allowed.has(canonical)) normalized.push(canonical);
  }
  return [...new Set(normalized)].sort();
}

function normalizeCapabilities(value) {
  if (!Array.isArray(value)) return [];
  const capabilities = new Set();
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const mapped = CAPABILITY_MAP[item];
    if (mapped) capabilities.add(mapped);
  }
  return [...capabilities].sort();
}

function validateModelId(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,159}$/.test(value)) {
    fail('openrouter_catalog_model_id_invalid');
  }
  return value;
}

function validatePage(payload, expectedOffset, expectedTotal = null) {
  if (!isObject(payload) || !Array.isArray(payload.data) || !Number.isSafeInteger(payload.total_count) ||
      payload.total_count < 0 || payload.total_count > MAX_RECORDS || !isObject(payload.links)) {
    fail('openrouter_catalog_page_schema_invalid');
  }
  if (expectedTotal !== null && payload.total_count !== expectedTotal) {
    fail('openrouter_catalog_total_count_changed');
  }
  if (payload.data.length > PAGE_SIZE) fail('openrouter_catalog_page_size_exceeded');
  if (expectedOffset > payload.total_count || expectedOffset + payload.data.length > payload.total_count) {
    fail('openrouter_catalog_page_range_invalid');
  }
  const expectedNextOffset = expectedOffset + payload.data.length;
  const next = payload.links.next;
  if (expectedNextOffset < payload.total_count) {
    if (payload.data.length !== PAGE_SIZE || typeof next !== 'string') {
      fail('openrouter_catalog_pagination_incomplete');
    }
    let nextUrl;
    try { nextUrl = new URL(next, 'https://openrouter.ai'); }
    catch { fail('openrouter_catalog_next_link_invalid'); }
    if (nextUrl.origin !== 'https://openrouter.ai' || nextUrl.pathname !== '/api/v1/models' ||
        nextUrl.searchParams.get('offset') !== String(expectedNextOffset) ||
        nextUrl.searchParams.get('limit') !== String(PAGE_SIZE) ||
        (nextUrl.searchParams.has('output_modalities') && nextUrl.searchParams.get('output_modalities') !== 'all')) {
      fail('openrouter_catalog_next_link_invalid');
    }
  } else {
    if (expectedNextOffset !== payload.total_count || (next !== null && next !== undefined)) {
      fail('openrouter_catalog_pagination_incomplete');
    }
  }
  return payload.data;
}

export function normalizeOpenRouterPublicCatalog(payload, { now } = {}) {
  if (!isObject(payload) || !Array.isArray(payload.data)) fail('openrouter_catalog_schema_invalid');
  if (payload.data.length > MAX_RECORDS) fail('openrouter_catalog_limit_exceeded');

  const observedAt = normalizeTimestamp(now);
  const expiresAt = new Date(Date.parse(observedAt) + 24 * 60 * 60 * 1000).toISOString();
  const seen = new Set();
  const models = [];

  for (const source of payload.data) {
    if (!isObject(source)) fail('openrouter_catalog_entry_invalid');
    const providerModelId = validateModelId(source.id);
    if (seen.has(providerModelId)) fail('openrouter_catalog_duplicate_model_id');
    seen.add(providerModelId);

    const name = typeof source.name === 'string' && source.name.trim() && source.name.length <= 160 &&
      !/[\u0000-\u001f\u007f]/.test(source.name)
      ? source.name.trim()
      : providerModelId;
    const architecture = isObject(source.architecture) ? source.architecture : {};
    const pricing = isObject(source.pricing) ? source.pricing : {};
    const inputPrice = normalizePrice(pricing.prompt);
    const outputPrice = normalizePrice(pricing.completion);
    const publicPricingEvidence = inputPrice === null && outputPrice === null ? [] : [{
      source: 'public_catalog',
      sourceRef: OPENROUTER_MODELS_URL,
      currency: 'USD',
      unit: 'USD/token',
      inputPrice,
      outputPrice,
      checkedAt: observedAt,
      expiresAt
    }];

    const rawContext = source.context_length;
    const contextLength = Number.isSafeInteger(rawContext) && rawContext > 0 && rawContext <= 10_000_000
      ? rawContext
      : null;

    const inputModalities = normalizeStringList(architecture.input_modalities, MODEL_MODALITIES);
    const outputModalities = normalizeStringList(architecture.output_modalities, MODEL_MODALITIES);
    const declaredCapabilitySet = new Set(normalizeCapabilities(source.supported_parameters));
    if (inputModalities.includes('image')) declaredCapabilitySet.add('vision');
    if (inputModalities.includes('audio')) declaredCapabilitySet.add('audioInput');
    if (outputModalities.includes('audio') || outputModalities.includes('speech')) declaredCapabilitySet.add('audioOutput');
    if (inputModalities.includes('rerank') || outputModalities.includes('rerank')) declaredCapabilitySet.add('reranking');

    models.push({
      provider: 'openrouter',
      providerModelId,
      displayName: name,
      discoverySource: 'public_catalog',
      catalogVersion: 'openrouter-public-v1',
      contextLength,
      inputModalities,
      outputModalities,
      declaredCapabilities: [...declaredCapabilitySet].sort(),
      capabilityEvidenceRefs: [],
      publicPricingEvidence,
      modelLifecycleStatus: 'active',
      lifecycleStatusObserved: false,
      firstDiscoveredAt: observedAt,
      lastDiscoveredAt: observedAt
    });
  }

  return {
    provider: 'openrouter',
    models,
    pricingObserved: models.filter((model) => model.publicPricingEvidence.length > 0).length,
    zeroPriceObservations: models.filter((model) => model.publicPricingEvidence.some((item) =>
      item.inputPrice === 0 || item.outputPrice === 0)).length,
    pagination: { mode: 'offset_limit', nextCursor: null, complete: true },
    observedAt
  };
}

export async function readOpenRouterCatalogResponse(response, { maxBytes = MAX_RESPONSE_BYTES } = {}) {
  if (!(response instanceof Response)) fail('openrouter_catalog_response_invalid');
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > MAX_RESPONSE_BYTES) {
    fail('openrouter_catalog_response_limit_invalid');
  }
  const contentType = response.headers.get('Content-Type') || '';
  if (!/^application\/(?:[a-z0-9.+-]+\+)?json(?:\s*;|$)/i.test(contentType)) {
    await response.body?.cancel().catch(() => {});
    fail('openrouter_catalog_content_type_invalid');
  }
  const declaredLength = response.headers.get('Content-Length');
  if (declaredLength !== null) {
    if (!/^\d+$/.test(declaredLength)) {
      await response.body?.cancel().catch(() => {});
      fail('openrouter_catalog_content_length_invalid');
    }
    if (Number(declaredLength) > maxBytes) {
      await response.body?.cancel().catch(() => {});
      fail('openrouter_catalog_response_too_large');
    }
  }
  const reader = response.body?.getReader();
  if (!reader) fail('openrouter_catalog_response_invalid');
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        try { await reader.cancel(); } catch {}
        fail('openrouter_catalog_response_too_large');
      }
      chunks.push(value);
    }
  } catch (error) {
    try { await reader.cancel(); } catch {}
    if (error?.message === 'openrouter_catalog_response_too_large') throw error;
    fail('openrouter_catalog_response_read_failed');
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { fail('openrouter_catalog_encoding_invalid'); }
  try { return JSON.parse(text); }
  catch { fail('openrouter_catalog_invalid_json'); }
}

function requestSignal(parentSignal, remainingMs) {
  const timeoutMs = Math.max(1, Math.min(REQUEST_TIMEOUT_MS, remainingMs));
  const timeoutSignal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.timeout(timeoutMs)
    : undefined;
  if (!parentSignal) return timeoutSignal;
  if (!timeoutSignal) return parentSignal;
  if (typeof AbortSignal.any === 'function') return AbortSignal.any([parentSignal, timeoutSignal]);
  return parentSignal;
}

export async function fetchOpenRouterPublicModelCatalog(options = {}) {
  validateApiKey(options.apiKey);
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== 'function') fail('openrouter_catalog_fetch_unavailable');
  const start = Date.now();
  const deadline = start + RUN_BUDGET_MS;
  const allModels = [];
  let totalCount = null;
  let pageCount = 0;

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) fail('openrouter_catalog_run_budget_exhausted');
    if (pageCount >= MAX_PAGES) fail('openrouter_catalog_page_limit_exceeded');

    const url = new URL(OPENROUTER_MODELS_URL);
    url.searchParams.set('output_modalities', 'all');
    url.searchParams.set('limit', String(PAGE_SIZE));
    url.searchParams.set('offset', String(offset));
    const signal = requestSignal(options.signal, remaining);
    const request = new Request(url, {
      method: 'GET',
      headers: { Accept: 'application/json', Authorization: `Bearer ${options.apiKey}` },
      redirect: 'error',
      cache: 'no-store',
      ...(signal ? { signal } : {})
    });

    let response;
    try { response = await fetchImpl(request); }
    catch { fail('openrouter_catalog_request_failed'); }
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      fail('openrouter_catalog_http_error');
    }
    const payload = await readOpenRouterCatalogResponse(response, { maxBytes: options.maxBytes ?? MAX_RESPONSE_BYTES });
    if (totalCount === null) totalCount = payload?.total_count;
    const data = validatePage(payload, offset, totalCount);
    allModels.push(...data);
    pageCount += 1;
    if (allModels.length > MAX_RECORDS) fail('openrouter_catalog_limit_exceeded');
    if (Date.now() >= deadline && allModels.length < totalCount) fail('openrouter_catalog_run_budget_exhausted');
    if (offset + data.length >= totalCount) break;
  }

  if (totalCount !== allModels.length) fail('openrouter_catalog_pagination_incomplete');
  const normalized = normalizeOpenRouterPublicCatalog({ data: allModels }, { now: options.now });
  return { ...normalized, pageCount, totalCount };
}

export const OPENROUTER_PUBLIC_CATALOG_LIMITS = Object.freeze({
  endpoint: OPENROUTER_MODELS_URL,
  maxRecords: MAX_RECORDS,
  maxResponseBytes: MAX_RESPONSE_BYTES,
  pageSize: PAGE_SIZE,
  maxPages: MAX_PAGES,
  requestTimeoutMs: REQUEST_TIMEOUT_MS,
  runBudgetMs: RUN_BUDGET_MS,
  outputModalities: 'all',
  paginationMode: 'offset_limit',
  authentication: 'bearer'
});
