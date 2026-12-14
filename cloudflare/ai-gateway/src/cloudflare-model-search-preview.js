const ENDPOINT = 'https://api.cloudflare.com/client/v4/accounts/';
const DEFAULTS = Object.freeze({
  perPage: 100,
  maxPages: 51,
  maxRecords: 5000,
  maxBytes: 2 * 1024 * 1024,
  previewLimit: 50,
  maxDurationMs: 25_000
});

function fail(code) { throw new Error(code); }
function isObject(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function safeString(value, maxLength, code) {
  if (typeof value !== 'string' || value.length < 1 || value.length > maxLength || /[\u0000-\u001f\u007f]/.test(value)) fail(code);
  return value;
}
function isJsonValue(value, depth = 0) {
  if (depth > 12) return false;
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.length <= 2048 && value.every(item => isJsonValue(item, depth + 1));
  if (!isObject(value)) return false;
  const keys = Object.keys(value);
  return keys.length <= 256 && keys.every(key => key.length <= 160 && isJsonValue(value[key], depth + 1));
}

/**
 * Validate the observed account Model Search item shape without assigning
 * undocumented semantics to id, name, source, tags, or property values.
 * This function is deliberately a preview parser, not a catalog normalizer.
 */
export function normalizeCloudflareModelSearchPreviewItem(item) {
  if (!isObject(item)) fail('cloudflare_model_search_item_invalid');
  const observedId = safeString(item.id, 100, 'cloudflare_model_search_item_id_invalid');
  const name = safeString(item.name, 160, 'cloudflare_model_search_item_name_invalid');
  if (!Number.isSafeInteger(item.source) || item.source < 0) fail('cloudflare_model_search_item_source_invalid');
  const description = safeString(item.description, 20_000, 'cloudflare_model_search_item_description_invalid');
  if (!isObject(item.task)) fail('cloudflare_model_search_task_invalid');
  const taskId = item.task.id;
  if (!(typeof taskId === 'string' && taskId.length > 0 && taskId.length <= 160 && !/[\u0000-\u001f\u007f]/.test(taskId)) &&
      !(Number.isSafeInteger(taskId) && taskId >= 0)) fail('cloudflare_model_search_task_invalid');
  const taskName = safeString(item.task.name, 160, 'cloudflare_model_search_task_invalid');
  if (item.task.description !== null && typeof item.task.description !== 'string') fail('cloudflare_model_search_task_invalid');
  if (typeof item.task.description === 'string' && (item.task.description.length > 4000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(item.task.description))) fail('cloudflare_model_search_task_invalid');
  const createdAt = safeString(item.created_at, 80, 'cloudflare_model_search_created_at_invalid');
  if (!Number.isFinite(Date.parse(createdAt)) || !/^\d{4}-\d{2}-\d{2}T/.test(createdAt)) fail('cloudflare_model_search_created_at_invalid');
  if (!Array.isArray(item.tags) || item.tags.length > 100 || item.tags.some(tag => typeof tag !== 'string' || tag.length > 160 || /[\u0000-\u001f\u007f]/.test(tag))) fail('cloudflare_model_search_tags_invalid');
  if (!Array.isArray(item.properties) || item.properties.length > 256) fail('cloudflare_model_search_properties_invalid');
  const propertyIds = [];
  for (const property of item.properties) {
    if (!isObject(property)) fail('cloudflare_model_search_properties_invalid');
    const propertyId = safeString(property.property_id, 160, 'cloudflare_model_search_properties_invalid');
    if (!Object.hasOwn(property, 'value') || !isJsonValue(property.value)) fail('cloudflare_model_search_properties_invalid');
    propertyIds.push(propertyId);
  }
  if (new Set(propertyIds).size !== propertyIds.length) fail('cloudflare_model_search_properties_invalid');

  return {
    observedId,
    name,
    description: description.slice(0, 240),
    sourceIdObserved: item.source,
    taskName,
    createdAt,
    tags: item.tags.slice(0, 20),
    tagCount: item.tags.length,
    propertyIds: propertyIds.slice(0, 40),
    propertyCount: propertyIds.length
  };
}

async function readJsonBounded(response, maxBytes) {
  if (!(response instanceof Response)) fail('cloudflare_model_search_response_invalid');
  const contentType = response.headers.get('Content-Type') || '';
  if (!/^application\/(?:[a-z0-9.+-]+\+)?json(?:\s*;|$)/i.test(contentType)) {
    await response.body?.cancel().catch(() => {});
    fail('cloudflare_model_search_content_type_invalid');
  }
  const length = response.headers.get('Content-Length');
  if (length !== null) {
    if (!/^\d+$/.test(length)) { await response.body?.cancel().catch(() => {}); fail('cloudflare_model_search_content_length_invalid'); }
    if (Number(length) > maxBytes) { await response.body?.cancel().catch(() => {}); fail('cloudflare_model_search_response_too_large'); }
  }
  const reader = response.body?.getReader();
  if (!reader) fail('cloudflare_model_search_response_invalid');
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) { await reader.cancel(); fail('cloudflare_model_search_response_too_large'); }
      chunks.push(value);
    }
  } catch (error) {
    try { await reader.cancel(); } catch {}
    if (error?.message === 'cloudflare_model_search_response_too_large') throw error;
    fail('cloudflare_model_search_response_read_failed');
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { fail('cloudflare_model_search_response_encoding_invalid'); }
  try { return { payload: JSON.parse(text), bytes: total }; }
  catch { fail('cloudflare_model_search_invalid_json'); }
}

/** Read-only, bounded enumeration. Never writes to Registry or creates access/billing evidence. */
export async function fetchCloudflareModelSearchPreview({
  accountId,
  apiToken,
  fetchImpl = globalThis.fetch,
  signal,
  now = () => Date.now(),
  perPage = DEFAULTS.perPage,
  maxPages = DEFAULTS.maxPages,
  maxRecords = DEFAULTS.maxRecords,
  maxBytes = DEFAULTS.maxBytes,
  previewLimit = DEFAULTS.previewLimit,
  maxDurationMs = DEFAULTS.maxDurationMs
} = {}) {
  if (typeof accountId !== 'string' || !/^[a-f0-9]{32}$/i.test(accountId)) fail('cloudflare_model_search_account_context_invalid');
  if (typeof apiToken !== 'string' || apiToken.length < 8 || apiToken.length > 1024 || /[\r\n]/.test(apiToken)) fail('cloudflare_model_search_token_invalid');
  if (typeof fetchImpl !== 'function') fail('cloudflare_model_search_fetch_unavailable');
  if (![perPage, maxPages, maxRecords, maxBytes, previewLimit, maxDurationMs].every(Number.isSafeInteger) ||
      perPage < 1 || perPage > 100 || maxPages < 1 || maxPages > 51 || maxRecords < 1 || maxRecords > 5000 ||
      maxBytes < 1024 || maxBytes > DEFAULTS.maxBytes || previewLimit < 1 || previewLimit > 100 || maxDurationMs < 1000 || maxDurationMs > 30_000) {
    fail('cloudflare_model_search_limits_invalid');
  }

  const startedAt = now();
  let totalBytes = 0;
  let totalObserved = 0;
  let pagesFetched = 0;
  const models = [];
  let partialReason = null;

  for (let page = 1; page <= maxPages; page += 1) {
    if (now() - startedAt >= maxDurationMs) { partialReason = 'time_limit'; break; }
    if (totalObserved >= maxRecords) { partialReason = 'record_limit'; break; }
    const pageSize = Math.min(perPage, maxRecords - totalObserved);
    const url = new URL(`${ENDPOINT}${accountId}/ai/models/search`);
    url.searchParams.set('page', String(page));
    url.searchParams.set('per_page', String(pageSize));
    const requestInit = {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiToken}`, Accept: 'application/json' },
      redirect: 'error',
      cache: 'no-store'
    };
    if (signal !== undefined) requestInit.signal = signal;
    let response;
    try { response = await fetchImpl(url.toString(), requestInit); }
    catch { fail('cloudflare_model_search_request_failed'); }
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      fail(response.status === 401 || response.status === 403 ? 'cloudflare_model_search_auth_failed'
        : response.status === 429 ? 'cloudflare_model_search_rate_limited' : 'cloudflare_model_search_http_error');
    }
    const remainingBytes = maxBytes - totalBytes;
    if (remainingBytes <= 0) { await response.body?.cancel().catch(() => {}); partialReason = 'byte_limit'; break; }
    let parsed;
    try {
      parsed = await readJsonBounded(response, remainingBytes);
    } catch (error) {
      if (error?.message === 'cloudflare_model_search_response_too_large' && totalBytes > 0) {
        partialReason = 'byte_limit';
        break;
      }
      throw error;
    }
    totalBytes += parsed.bytes;
    pagesFetched += 1;
    const payload = parsed.payload;
    if (!isObject(payload) || payload.success !== true || !Array.isArray(payload.result) ||
        !Array.isArray(payload.errors) || !Array.isArray(payload.messages) || payload.errors.length > 0 ||
        payload.messages.some(message => typeof message !== 'string')) {
      fail('cloudflare_model_search_envelope_invalid');
    }
    if (payload.result.length > pageSize) fail('cloudflare_model_search_page_invalid');
    if (payload.result.length === 0) {
      return {
        status: 'observed',
        provider: 'cloudflare',
        paginationComplete: true,
        pagesFetched,
        totalObserved,
        previewTruncated: totalObserved > models.length,
        models,
        persisted: false,
        canonicalIdentityVerified: false,
        modelScopeVerified: false,
        entitlementOrBillingInferred: false
      };
    }
    const normalized = payload.result.map(normalizeCloudflareModelSearchPreviewItem);
    totalObserved += normalized.length;
    const remainingRecords = maxRecords - models.length;
    const take = Math.max(0, Math.min(remainingRecords, previewLimit - models.length));
    models.push(...normalized.slice(0, take));
    if (totalObserved > maxRecords) { partialReason = 'record_limit'; break; }
    // Continue paging for an accurate observed count, but never retain more than the preview cap.
    if (page === maxPages) partialReason = 'page_limit';
  }

  return {
    status: 'partial',
    provider: 'cloudflare',
    paginationComplete: false,
    pagesFetched,
    totalObserved,
    previewTruncated: totalObserved > models.length,
    partialReason: partialReason || 'limit_reached',
    models,
    persisted: false,
    canonicalIdentityVerified: false,
    modelScopeVerified: false,
    entitlementOrBillingInferred: false
  };
}

export const CLOUDFLARE_MODEL_SEARCH_PREVIEW_LIMITS = DEFAULTS;
