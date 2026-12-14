import {
  PROVIDERS,
  validateTelegramInitData,
  TELEGRAM_PRODUCTION_ED25519_PUBLIC_KEY,
  parseOwnerIds,
  validateModelInput,
  encryptApiKey,
  decryptApiKey,
  isFreeModel,
  getModelCostTier,
  isModelAllowedByPolicy,
  isModelReadyForActivation,
  toPublicModel
} from './core.js';

import {
  REGISTRY_RECORD_FAMILIES,
  registryRecordStorageKey,
  registryRecordStoragePrefix,
  validateVersionedRegistryRecord,
  buildRegistryIndexEntries
} from './registry-foundation.js';

import {
  parseProviderFingerprintKeyring,
  fingerprintCredentialCandidates,
  fingerprintPrincipalScopeCandidates,
  createProviderConnectionRecord,
  createProviderPrincipalRecord,
  linkProviderPrincipal
} from './provider-identity.js';

import { fetchProviderModelCatalog } from './provider-model-discovery.js';
import { fetchCloudflareModelSearchPreview } from './cloudflare-model-search-preview.js';
import { listProviderDirectory } from './provider-directory.js';
import { fetchOpenRouterPublicModelCatalog } from './openrouter-public-catalog.js';

const MAX_BODY_BYTES = 24 * 1024;
const MAX_PROVIDER_RESPONSE_BYTES = 96 * 1024;
const TEST_TIMEOUT_MS = 20_000;
const CHAT_TIMEOUT_MS = 25_000;
const PROVIDER_MODEL_DISCOVERY_RUN_BUDGET_MS = 30_000;
const MAX_CHAT_ATTEMPTS = 3;
const CHAT_USER_DAILY_LIMIT = 5;
const CHAT_GATEWAY_DAILY_LIMIT = 40;
const CHAT_GATEWAY_PER_MINUTE_LIMIT = 12;
export const CHAT_PRIVACY_POLICY_VERSION = '2026-12-10-v1';
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const DEFAULT_REGISTRY = () => ({
  version: 2,
  revision: 0,
  updatedAt: null,
  defaultModelId: null,
  allowPaidModels: false,
  models: []
});

const EDUCATIONAL_SYSTEM_PROMPT = [
  'You are RxORA AI, a general educational medication-information assistant.',
  'Answer in the language used by the user. Be clear, careful, and concise.',
  'You do not have access to RxORA medical reference PDFs, a verified drug database, a patient record, or live clinical guidelines in this chat.',
  'Never invent citations, guideline quotations, registration status, interaction findings, prices, or claims that you checked a source.',
  'You may explain general medical and medication concepts for education. Do not diagnose a person, prescribe or select treatment, recommend starting/stopping/changing a medicine, or provide individualized doses, dose calculations, dose adjustments, or infusion instructions.',
  'For requests involving a personal dose, patient-specific treatment, contraindications or interactions, explain that the information cannot be safely determined in this chat and direct the user to a licensed clinician or pharmacist with the complete medication and patient context.',
  'For possible emergencies or severe symptoms, advise seeking local emergency medical care immediately; do not attempt remote triage.',
  'Distinguish established general facts from uncertainty. Ask for clarification when the question is ambiguous, but do not ask for patient identifiers.',
  'Do not request or repeat full names, phone numbers, addresses, national IDs, medical record numbers, photographs of prescriptions, or other identifying patient information.',
  'End medical answers with a brief reminder that this is educational information, not diagnosis or prescribing.'
].join(' ');

function jsonResponse(status, payload, cors = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
      'Pragma': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      ...cors
    }
  });
}

function corsFor(request, env) {
  const origin = request.headers.get('Origin');
  const allowed = String(env.APP_ORIGIN || '').trim().replace(/\/$/, '');
  if (!origin || !allowed || origin.replace(/\/$/, '') !== allowed) return null;
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Telegram-Init-Data',
    'Access-Control-Max-Age': '600',
    'Vary': 'Origin'
  };
}

async function readJsonBody(request) {
  const contentType = request.headers.get('Content-Type') || '';
  if (!contentType.toLowerCase().includes('application/json')) throw new Error('content_type_must_be_json');
  const declaredLength = Number(request.headers.get('Content-Length') || 0);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) throw new Error('request_body_too_large');

  const reader = request.body?.getReader();
  if (!reader) return {};
  const chunks = [];
  let total = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new Error('request_body_too_large');
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { merged.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(decoder.decode(merged) || '{}'); }
  catch { throw new Error('request_json_invalid'); }
}

async function readJsonLimited(response, maxBytes = MAX_PROVIDER_RESPONSE_BYTES) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('provider_invalid_json');
  const chunks = [];
  let total = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error('provider_response_too_large');
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { merged.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(decoder.decode(merged)); }
  catch { throw new Error('provider_invalid_json'); }
}

function validateStoredRegistry(registry) {
  if (!registry || typeof registry !== 'object' || Array.isArray(registry)) throw new Error('registry_data_corrupt');
  if (registry.version !== 2 || !Number.isSafeInteger(registry.revision) || registry.revision < 0) throw new Error('registry_data_corrupt');
  if (typeof registry.allowPaidModels !== 'boolean') throw new Error('registry_data_corrupt');
  if (registry.allowPaidFallbacks !== undefined && typeof registry.allowPaidFallbacks !== 'boolean') throw new Error('registry_data_corrupt');
  if (registry.allowPremiumModels !== undefined && typeof registry.allowPremiumModels !== 'boolean') throw new Error('registry_data_corrupt');
  if (!(registry.defaultModelId === null || typeof registry.defaultModelId === 'string')) throw new Error('registry_data_corrupt');
  if (!Array.isArray(registry.models) || registry.models.length > 20) throw new Error('registry_data_corrupt');
  const ids = new Set();
  for (const model of registry.models) {
    if (!model || typeof model !== 'object' || Array.isArray(model)) throw new Error('registry_data_corrupt');
    if (typeof model.id !== 'string' || !model.id || model.id.length > 100 || ids.has(model.id)) throw new Error('registry_data_corrupt');
    ids.add(model.id);
    if (!Object.hasOwn(PROVIDERS, model.provider)) throw new Error('registry_data_corrupt');
    if (typeof model.label !== 'string' || !model.label.trim() || model.label.length > 60) throw new Error('registry_data_corrupt');
    const validModelId = model.provider === 'cloudflare'
      ? /^@cf\/[A-Za-z0-9._:/-]{1,115}$/.test(model.modelId)
      : /^[A-Za-z0-9._:/-]{1,120}$/.test(model.modelId);
    if (typeof model.modelId !== 'string' || !validModelId) throw new Error('registry_data_corrupt');
    if (typeof model.active !== 'boolean') throw new Error('registry_data_corrupt');
    if (model.billingTier !== undefined && model.billingTier !== 'free' && model.billingTier !== 'paid') throw new Error('registry_data_corrupt');
    if (model.accessTier !== undefined && model.accessTier !== 'free' && model.accessTier !== 'premium') throw new Error('registry_data_corrupt');
    if (!(model.cooldownUntil === undefined || model.cooldownUntil === null || (typeof model.cooldownUntil === 'string' && Number.isFinite(Date.parse(model.cooldownUntil))))) throw new Error('registry_data_corrupt');
    if (model.encryptedKey?.algorithm !== 'AES-256-GCM' || typeof model.encryptedKey.iv !== 'string' || typeof model.encryptedKey.ciphertext !== 'string') throw new Error('registry_data_corrupt');
    if (!(model.lastTest === null || (model.lastTest && typeof model.lastTest === 'object' && typeof model.lastTest.ok === 'boolean' && typeof model.lastTest.checkedAt === 'string' && Number.isFinite(Date.parse(model.lastTest.checkedAt))))) throw new Error('registry_data_corrupt');
    if (typeof model.createdAt !== 'string' || !Number.isFinite(Date.parse(model.createdAt)) || typeof model.updatedAt !== 'string' || !Number.isFinite(Date.parse(model.updatedAt))) throw new Error('registry_data_corrupt');
  }
  if (registry.defaultModelId !== null && !ids.has(registry.defaultModelId)) throw new Error('registry_data_corrupt');
  return registry;
}

function getRegistryStub(env) {
  if (!env.AI_REGISTRY) throw new Error('registry_storage_not_configured');
  const id = env.AI_REGISTRY.idFromName('rxora-ai-global-registry-v1');
  return env.AI_REGISTRY.get(id);
}

async function loadRegistry(env) {
  const stub = getRegistryStub(env);
  const response = await stub.fetch('https://registry.internal/registry/read', { method: 'GET' });
  if (!response.ok) throw new Error('registry_read_failed');
  const data = await response.json();
  return validateStoredRegistry(data);
}

async function saveRegistry(env, registry) {
  const stub = getRegistryStub(env);
  const response = await stub.fetch('https://registry.internal/registry/write', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(registry)
  });
  const payload = await response.json().catch(() => ({}));
  if (response.status === 409) throw new Error('registry_write_conflict');
  if (!response.ok || !payload.registry) throw new Error('registry_write_failed');
  Object.assign(registry, payload.registry);
  return registry;
}

async function consumeQuota(env, payload) {
  const stub = getRegistryStub(env);
  const response = await stub.fetch('https://registry.internal/quota', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!response.ok) throw new Error('quota_service_unavailable');
  return response.json();
}


async function recordChatConsent(env, userId) {
  const stub = getRegistryStub(env);
  const response = await stub.fetch('https://registry.internal/consent/record', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: String(userId), policyVersion: CHAT_PRIVACY_POLICY_VERSION })
  });
  if (!response.ok) throw new Error('chat_consent_storage_unavailable');
  return response.json();
}

async function revokeChatConsent(env, userId) {
  const stub = getRegistryStub(env);
  const response = await stub.fetch('https://registry.internal/consent/revoke', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: String(userId) })
  });
  if (!response.ok) throw new Error('chat_consent_storage_unavailable');
  return response.json();
}

function publicList(registry) {
  return {
    models: registry.models.map((model) => toPublicModel(model, registry.defaultModelId, registry)).filter(Boolean),
    defaultModelId: registry.defaultModelId,
    allowPaidModels: registry.allowPaidModels === true,
    allowPaidFallbacks: registry.allowPaidFallbacks === true,
    allowPremiumModels: registry.allowPremiumModels === true,
    policy: {
      defaultCostTier: 'free',
      paidModelsRequireManualEnable: true,
      paidModelsUsedAsAutomaticFallback: registry.allowPaidModels === true && registry.allowPaidFallbacks === true
    },
    providers: Object.entries(PROVIDERS).map(([id, provider]) => ({ id, label: provider.label }))
  };
}

function findModel(registry, id) {
  const model = registry.models.find((item) => item.id === id);
  if (!model) throw new Error('model_not_found');
  return model;
}

async function authorizeTelegramUser(request, env) {
  if (!env.TELEGRAM_BOT_ID) throw new Error('gateway_auth_not_configured');
  const raw = request.headers.get('X-Telegram-Init-Data') || '';
  const identity = await validateTelegramInitData(raw, String(env.TELEGRAM_BOT_ID), { publicKeyHex: String(env.TELEGRAM_PUBLIC_KEY_HEX || TELEGRAM_PRODUCTION_ED25519_PUBLIC_KEY) });
  return identity.userId;
}

async function authorizeOwner(request, env) {
  if (!env.OWNER_TELEGRAM_IDS) throw new Error('gateway_auth_not_configured');
  const userId = await authorizeTelegramUser(request, env);
  const owners = parseOwnerIds(env.OWNER_TELEGRAM_IDS);
  if (!owners.has(userId)) throw new Error('owner_access_denied');
  return userId;
}

function extractAssistantText(message) {
  const content = message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content.map((part) => {
      if (typeof part === 'string') return part;
      if (part && typeof part === 'object' && typeof part.text === 'string') return part.text;
      return '';
    }).filter(Boolean).join('');
  }
  if (content && typeof content === 'object' && typeof content.text === 'string') return content.text;
  return '';
}

function logProviderTransportFailure(stage, model, error) {
  const provider = PROVIDERS[model.provider];
  console.error('[rxora-ai-gateway] provider transport failure', {
    stage,
    provider: model.provider,
    providerHost: provider ? new URL(provider.baseUrl).host : 'unknown',
    errorName: String(error?.name || 'Error').slice(0, 40),
    causeCode: String(error?.cause?.code || '').slice(0, 64)
  });
}

function buildProviderRequestBody(model, messages, maxOutputTokens, temperature) {
  const body = { model: model.modelId, messages, stream: false };
  if (model.provider === 'groq') {
    body.max_completion_tokens = maxOutputTokens;
    if (/^openai\/gpt-oss-(?:20b|120b|safeguard-20b)$/.test(model.modelId)) body.include_reasoning = false;
  } else {
    body.max_tokens = maxOutputTokens;
    if (model.provider === 'openrouter') body.reasoning = { effort: 'minimal', exclude: true };
  }
  // GPT-OSS reasoning models use their own decoding defaults; omit temperature.
  if (temperature !== undefined && !(model.provider === 'groq' && /^openai\/gpt-oss-/.test(model.modelId))) {
    body.temperature = temperature;
  }
  return body;
}

function resolveProviderBaseUrl(providerId, env) {
  const provider = PROVIDERS[providerId];
  if (!provider) throw new Error('provider_not_supported');
  if (providerId !== 'cloudflare') return provider.baseUrl;

  const accountId = String(env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  if (!/^[a-f0-9]{32}$/i.test(accountId)) {
    throw new Error('cloudflare_account_id_not_configured');
  }
  return provider.baseUrl + '/' + accountId + '/ai/v1';
}

async function probeModel(model, env) {
  if (!env.VAULT_ENCRYPTION_KEY) throw new Error('vault_encryption_key_not_configured');
  const provider = PROVIDERS[model.provider];
  if (!provider) throw new Error('provider_not_supported');
  let baseUrl;
  try { baseUrl = resolveProviderBaseUrl(model.provider, env); }
  catch (error) { return { ok: false, latencyMs: 0, errorCode: String(error?.message || 'provider_configuration_invalid') }; }
  let apiKey;
  try { apiKey = await decryptApiKey(model.encryptedKey, env.VAULT_ENCRYPTION_KEY); }
  catch { throw new Error('vault_decryption_failed'); }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TEST_TIMEOUT_MS);
  const started = Date.now();
  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      redirect: 'error',
      signal: controller.signal,
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        ...(model.provider === 'openrouter' ? { 'HTTP-Referer': env.APP_ORIGIN, 'X-Title': 'RxORA AI connectivity test' } : {})
      },
      body: JSON.stringify(buildProviderRequestBody(
        model,
        [{ role: 'user', content: 'Reply with exactly: RXORA_OK' }],
        256
      ))
    });
    const latencyMs = Date.now() - started;
    if (!response.ok) return { ok: false, latencyMs, errorCode: `provider_http_${response.status}` };
    let payload;
    try { payload = await readJsonLimited(response, 32 * 1024); }
    catch (error) {
      return { ok: false, latencyMs, errorCode: error?.message === 'provider_response_too_large' ? 'provider_response_too_large' : 'provider_invalid_json' };
    }
    const choice = payload?.choices?.[0];
    const answer = extractAssistantText(choice?.message).trim();
    if (!answer) {
      return {
        ok: false,
        latencyMs,
        errorCode: choice?.finish_reason === 'length' ? 'provider_output_limit_reached' : 'provider_empty_response'
      };
    }
    if (!answer.includes('RXORA_OK')) return { ok: false, latencyMs, errorCode: 'provider_unexpected_response' };
    return { ok: true, latencyMs, errorCode: null };
  } catch (error) {
    const timedOut = error?.name === 'AbortError' || error?.name === 'TimeoutError';
    if (!timedOut) logProviderTransportFailure('model_probe', model, error);
    return {
      ok: false,
      latencyMs: Date.now() - started,
      errorCode: timedOut ? 'provider_timeout' : 'provider_network_error'
    };
  } finally {
    clearTimeout(timer);
  }
}

function validateChatConsent(consent) {
  if (!consent || typeof consent !== 'object' || Array.isArray(consent) || consent.accepted !== true) {
    throw new Error('chat_consent_required');
  }
  if (consent.policyVersion !== CHAT_PRIVACY_POLICY_VERSION) {
    throw new Error('chat_consent_version_required');
  }
}

const PATIENT_SPECIFIC_DOSE_PATTERN = /(\b(dose|dosage|mg\s*\/\s*kg|mg\s+per\s+kg|dose\s*calculation|how many mg|how much should i give|what dose should i give)\b|جرعة|الجرعه|الجرعة|كم\s*(?:جرعة|ملغم|مليغرام|اعطي|أعطي)|احسب\s*(?:الجرعة|جرعه))/i;

function validateChatMessages(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || !Array.isArray(input.messages)) throw new Error('chat_input_invalid');
  if (input.messages.length < 1 || input.messages.length > 8) throw new Error('chat_history_invalid');
  const submitted = input.messages.map((item) => {
    if (!item || typeof item !== 'object' || !['user', 'assistant'].includes(item.role)) throw new Error('chat_message_invalid');
    if (typeof item.content !== 'string') throw new Error('chat_message_invalid');
    const content = item.content.trim();
    if (!content || content.length > 2_000) throw new Error('chat_message_invalid');
    return { role: item.role, content };
  });
  if (submitted[submitted.length - 1].role !== 'user') throw new Error('chat_last_message_must_be_user');

  // Browser-supplied assistant turns are not authenticated, so never forward them upstream.
  const userMessages = submitted.filter((item) => item.role === 'user');
  if (userMessages.some((item) => PATIENT_SPECIFIC_DOSE_PATTERN.test(item.content))) {
    throw new Error('patient_specific_dosing_not_supported');
  }
  return userMessages;
}

function selectChatCandidates(registry) {
  const now = Date.now();
  const ready = registry.models.filter((model) =>
    model.active === true &&
    isModelReadyForActivation(model) &&
    isModelAllowedByPolicy(model, registry) &&
    (model.accessTier !== 'premium' || registry.allowPremiumModels === true) &&
    (!model.cooldownUntil || Date.parse(model.cooldownUntil) <= now)
  );
  const configuredDefault = registry.models.find((model) => model.id === registry.defaultModelId) || null;
  const defaultModel = ready.find((model) => model.id === registry.defaultModelId) || null;
  // A cooldown temporarily skips the primary; it does not revoke the owner's
  // explicit paid-fallback opt-in. All other primary eligibility rules still apply.
  const defaultCanAuthorizePaidFallback = Boolean(
    configuredDefault &&
    configuredDefault.active === true &&
    isModelReadyForActivation(configuredDefault) &&
    isModelAllowedByPolicy(configuredDefault, registry) &&
    (configuredDefault.accessTier !== 'premium' || registry.allowPremiumModels === true)
  );
  const mayUsePaidFallbacks = Boolean(
    defaultCanAuthorizePaidFallback &&
    registry.allowPaidModels === true &&
    registry.allowPaidFallbacks === true
  );
  const fallbacks = ready.filter((model) => {
    if (model.id === defaultModel?.id) return false;
    return getModelCostTier(model) === 'free' || mayUsePaidFallbacks;
  });
  const seenProviders = new Set(configuredDefault ? [configuredDefault.provider] : []);
  const firstModelPerProvider = [];
  const additionalSameProviderModels = [];
  for (const model of fallbacks) {
    if (seenProviders.has(model.provider)) additionalSameProviderModels.push(model);
    else {
      seenProviders.add(model.provider);
      firstModelPerProvider.push(model);
    }
  }
  // Try one model per distinct provider before another model on a provider
  // whose organization-level quota may already be exhausted.
  return [...(defaultModel ? [defaultModel] : []), ...firstModelPerProvider, ...additionalSameProviderModels];
}

function parseProviderDurationMs(value, now = Date.now()) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  if (/^\d+(?:\.\d+)?$/.test(raw)) return Number(raw) * 1000;
  const dateValue = Date.parse(raw);
  if (Number.isFinite(dateValue) && dateValue > now) return dateValue - now;
  const tokenPattern = /(\d+(?:\.\d+)?)(ms|d|h|m|s)/g;
  let match;
  let total = 0;
  let consumed = '';
  while ((match = tokenPattern.exec(raw)) !== null) {
    consumed += match[0];
    const amount = Number(match[1]);
    const unit = match[2];
    total += amount * (unit === 'd' ? 86_400_000 : unit === 'h' ? 3_600_000 : unit === 'm' ? 60_000 : unit === 's' ? 1000 : 1);
  }
  if (consumed && consumed.length === raw.replace(/[ ,]/g, '').length) return total;
  return null;
}

function getProviderCooldownUntil(response, now = Date.now()) {
  if (response.status !== 429) return null;
  const remainingRequests = response.headers.get('x-ratelimit-remaining-requests');
  const remainingTokens = response.headers.get('x-ratelimit-remaining-tokens');
  let duration = null;
  if (remainingRequests === '0') duration = parseProviderDurationMs(response.headers.get('x-ratelimit-reset-requests'), now);
  if (!duration && remainingTokens === '0') duration = parseProviderDurationMs(response.headers.get('x-ratelimit-reset-tokens'), now);
  if (!duration) duration = parseProviderDurationMs(response.headers.get('retry-after'), now);
  if (!duration) duration = 60_000;
  duration = Math.max(1000, Math.min(duration, 24 * 60 * 60 * 1000));
  return new Date(now + duration).toISOString();
}

function logProviderRateLimit(stage, model, response, cooldownUntil) {
  const provider = PROVIDERS[model.provider];
  console.warn('[rxora-ai-gateway] provider rate limited', {
    stage,
    provider: model.provider,
    providerHost: provider ? new URL(provider.baseUrl).host : 'unknown',
    status: response.status,
    remainingRequests: response.headers.get('x-ratelimit-remaining-requests'),
    remainingTokens: response.headers.get('x-ratelimit-remaining-tokens'),
    resetRequests: response.headers.get('x-ratelimit-reset-requests'),
    resetTokens: response.headers.get('x-ratelimit-reset-tokens'),
    retryAfter: response.headers.get('retry-after'),
    cooldownUntil
  });
}

function isRetryableProviderFailure(errorCode) {
  if (['provider_timeout', 'provider_network_error', 'provider_invalid_json', 'provider_empty_response', 'provider_unexpected_response', 'provider_response_too_large', 'provider_output_limit_reached'].includes(errorCode)) return true;
  const status = Number(String(errorCode || '').replace('provider_http_', ''));
  return status === 408 || status === 425 || status === 429 || (status >= 500 && status <= 599);
}

async function completeWithModel(model, messages, env) {
  const provider = PROVIDERS[model.provider];
  if (!provider) return { ok: false, errorCode: 'provider_not_supported' };
  let baseUrl;
  try { baseUrl = resolveProviderBaseUrl(model.provider, env); }
  catch (error) { return { ok: false, errorCode: String(error?.message || 'provider_configuration_invalid') }; }
  let apiKey;
  try { apiKey = await decryptApiKey(model.encryptedKey, env.VAULT_ENCRYPTION_KEY); }
  catch { return { ok: false, errorCode: 'vault_decryption_failed' }; }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);
  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      redirect: 'error',
      signal: controller.signal,
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        ...(model.provider === 'openrouter' ? { 'HTTP-Referer': env.APP_ORIGIN, 'X-Title': 'RxORA AI educational assistant' } : {})
      },
      body: JSON.stringify(buildProviderRequestBody(
        model,
        [{ role: 'system', content: EDUCATIONAL_SYSTEM_PROMPT }, ...messages],
        1200,
        0.2
      ))
    });
    if (!response.ok) {
      const cooldownUntil = getProviderCooldownUntil(response);
      if (cooldownUntil) logProviderRateLimit('chat_completion', model, response, cooldownUntil);
      return { ok: false, errorCode: `provider_http_${response.status}`, cooldownUntil };
    }
    const payload = await readJsonLimited(response);
    const choice = payload?.choices?.[0];
    const reply = extractAssistantText(choice?.message).trim();
    if (!reply) {
      return {
        ok: false,
        errorCode: choice?.finish_reason === 'length' ? 'provider_output_limit_reached' : 'provider_empty_response'
      };
    }
    return {
      ok: true,
      reply: reply.slice(0, 12_000),
      resolvedModelId: typeof payload.model === 'string' ? payload.model.slice(0, 160) : model.modelId
    };
  } catch (error) {
    const timedOut = error?.name === 'AbortError' || error?.name === 'TimeoutError';
    if (!timedOut) logProviderTransportFailure('chat_completion', model, error);
    return { ok: false, errorCode: timedOut ? 'provider_timeout' : 'provider_network_error' };
  } finally {
    clearTimeout(timer);
  }
}

async function persistModelCooldown(env, modelId, cooldownUntil) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const latest = await loadRegistry(env);
    const model = latest.models.find((item) => item.id === modelId);
    if (!model) return;
    if (model.cooldownUntil && Date.parse(model.cooldownUntil) >= Date.parse(cooldownUntil)) return;
    model.cooldownUntil = cooldownUntil;
    try {
      await saveRegistry(env, latest);
      return;
    } catch (error) {
      if (error?.message !== 'registry_write_conflict' || attempt === 2) throw error;
    }
  }
}

async function persistProviderCooldown(env, providerId, cooldownUntil) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const latest = await loadRegistry(env);
    let changed = false;
    for (const item of latest.models) {
      if (item.provider !== providerId) continue;
      if (!item.cooldownUntil || Date.parse(item.cooldownUntil) < Date.parse(cooldownUntil)) {
        item.cooldownUntil = cooldownUntil;
        changed = true;
      }
    }
    if (!changed) return;
    try {
      await saveRegistry(env, latest);
      return;
    } catch (error) {
      if (error?.message !== 'registry_write_conflict' || attempt === 2) throw error;
    }
  }
}

async function persistCooldownsBestEffort(env, model, cooldownUntil) {
  const operations = [
    ['model', () => persistModelCooldown(env, model.id, cooldownUntil)],
    ['provider', () => persistProviderCooldown(env, model.provider, cooldownUntil)]
  ];
  for (const [scope, persist] of operations) {
    try {
      await persist();
    } catch {
      // Cooldown persistence is advisory: never block an in-memory provider failover.
      // Log only a fixed message and validated provider/scope; never log exception details.
      console.warn('[rxora-ai-gateway] cooldown persistence failed', {
        scope,
        provider: model.provider
      });
    }
  }
}

async function handleChatRoute(request, env, cors) {
  const userId = await authorizeTelegramUser(request, env);
  const body = await readJsonBody(request);
  validateChatConsent(body.consent);
  const messages = validateChatMessages(body);
  const registry = await loadRegistry(env);
  const candidates = selectChatCandidates(registry).slice(0, MAX_CHAT_ATTEMPTS);
  if (candidates.length === 0) throw new Error('free_model_unavailable');

  const firstAttemptQuota = await consumeQuota(env, { type: 'chat', userId: String(userId) });
  if (!firstAttemptQuota.allowed) throw new Error(firstAttemptQuota.code || 'chat_gateway_daily_limit_reached');

  let lastError = 'ai_provider_unavailable';
  let consentRecorded = false;
  let attempts = 0;
  const exhaustedProviders = new Set();
  for (const model of candidates) {
    if (exhaustedProviders.has(model.provider) || attempts >= MAX_CHAT_ATTEMPTS) continue;
    if (attempts > 0) {
      const fallbackQuota = await consumeQuota(env, { type: 'provider' });
      if (!fallbackQuota.allowed) throw new Error(fallbackQuota.code || 'chat_gateway_daily_limit_reached');
    }
    if (!consentRecorded) {
      // Record only the policy version and server time immediately before the first upstream request.
      await recordChatConsent(env, userId);
      consentRecorded = true;
    }
    attempts += 1;
    const result = await completeWithModel(model, messages, env);
    if (result.ok) {
      return jsonResponse(200, {
        reply: result.reply,
        provider: model.provider,
        modelId: model.modelId,
        resolvedModelId: result.resolvedModelId,
        costTier: getModelCostTier(model),
        accessTier: model.accessTier === 'premium' ? 'premium' : 'free',
        fallbackUsed: registry.defaultModelId
          ? model.id !== registry.defaultModelId
          : attempts > 1,
        attempts,
        disclaimer: 'Educational information only; not diagnosis, prescribing, or a clinical safety clearance.'
      }, cors);
    }
    lastError = result.errorCode || 'ai_provider_unavailable';
    if (result.cooldownUntil) {
      // Exclude this provider for the current request even if registry storage is unavailable.
      exhaustedProviders.add(model.provider);
      await persistCooldownsBestEffort(env, model, result.cooldownUntil);
    }
    if (!isRetryableProviderFailure(lastError)) break;
  }
  throw new Error(lastError === 'provider_http_429' ? 'all_providers_rate_limited' : 'ai_providers_unavailable');
}

async function handleChatConsentRevoke(request, env, cors) {
  const userId = await authorizeTelegramUser(request, env);
  await revokeChatConsent(env, userId);
  return jsonResponse(200, { revoked: true }, cors);
}


const PROVIDER_CONNECTION_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const PROVIDER_PRINCIPAL_SCOPES = new Set(['account', 'organization', 'project', 'workspace', 'provider_specific']);

function assertProviderConnectionBody(body, allowedKeys) {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).some((key) => !allowedKeys.includes(key))) {
    throw new Error('provider_connection_input_invalid');
  }
}

function assertProviderPrincipalBody(body, allowedKeys) {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).some((key) => !allowedKeys.includes(key))) {
    throw new Error('provider_principal_input_invalid');
  }
}

function publicProviderConnection(record) {
  return {
    id: record.id,
    provider: record.provider,
    connectionStatus: record.connectionStatus,
    providerPrincipalRefs: [...record.providerPrincipalRefs],
    verificationMetadata: {
      source: record.verificationMetadata.source,
      checkedAt: record.verificationMetadata.checkedAt,
      confidence: record.verificationMetadata.confidence
    },
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    lastVerifiedAt: record.lastVerifiedAt,
    hasCredential: true,
    accountContextConfigured: Boolean(record.providerContext?.kind === 'cloudflare_account' && record.providerContext.encryptedAccountId?.algorithm === 'AES-256-GCM')
  };
}

async function providerConnectionRegistryRequest(env, path, body) {
  const stub = getRegistryStub(env);
  const response = await stub.fetch('https://registry.internal' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof payload.error === 'string' ? payload.error : 'provider_connection_storage_unavailable');
  }
  return payload;
}

async function providerModelDefinitionBatchRegistryRequest(env, body) {
  const serializedBody = JSON.stringify(body);
  if (encoder.encode(serializedBody).byteLength > MAX_REGISTRY_INTERNAL_BODY_BYTES) {
    throw new Error('registry_internal_body_too_large');
  }

  const stub = getRegistryStub(env);
  const response = await stub.fetch(
    'https://registry.internal/registry/v1/provider-model-definitions/upsert-batch',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: serializedBody
    }
  );

  const payload = await readJsonLimited(response, 128 * 1024).catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof payload.error === 'string'
        ? payload.error
        : 'provider_model_definition_storage_unavailable'
    );
  }
  return payload;
}

async function connectionModelAccessDiscoveryBatchRegistryRequest(env, body) {
  const serializedBody = JSON.stringify(body);
  if (encoder.encode(serializedBody).byteLength > MAX_REGISTRY_INTERNAL_BODY_BYTES) {
    throw new Error('registry_internal_body_too_large');
  }

  const stub = getRegistryStub(env);
  const response = await stub.fetch(
    'https://registry.internal/registry/v1/connection-model-access/discovery-upsert-batch',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: serializedBody
    }
  );
  const payload = await readJsonLimited(response, 16 * 1024).catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof payload.error === 'string'
        ? payload.error
        : 'registry_model_access_storage_unavailable'
    );
  }
  return payload;
}

async function readProviderConnection(env, id) {
  const payload = await providerConnectionRegistryRequest(env, '/registry/v1/record/get', {
    type: 'providerConnection', identity: { id }
  });
  return payload.found ? payload.record : null;
}

function publicProviderPrincipal(record) {
  return {
    id: record.id,
    provider: record.provider,
    scopeType: record.scopeType,
    identitySource: record.identitySource,
    confidence: record.confidence,
    verifiedAt: record.verifiedAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt
  };
}

async function readProviderPrincipal(env, id) {
  const payload = await providerConnectionRegistryRequest(env, '/registry/v1/record/get', {
    type: 'providerPrincipal', identity: { id }
  });
  return payload.found ? payload.record : null;
}

async function handleOwnerProviderConnectionRoute(path, body, env) {
  if (path === '/owner/provider-connections/list') {
    assertProviderConnectionBody(body, ['limit', 'cursor']);
    const limit = body.limit === undefined ? 50 : body.limit;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new Error('provider_connection_page_limit_invalid');
    if (body.cursor !== undefined && body.cursor !== null &&
        (typeof body.cursor !== 'string' || !body.cursor.startsWith('providerConnection:v1:') || body.cursor.length > 400)) {
      throw new Error('provider_connection_cursor_invalid');
    }
    const page = await providerConnectionRegistryRequest(env, '/registry/v1/records/list', {
      type: 'providerConnection', limit, cursor: body.cursor ?? null
    });
    return jsonResponse(200, {
      connections: page.records.map(publicProviderConnection),
      nextCursor: page.nextCursor
    });
  }

  if (path === '/owner/provider-connections/save') {
    assertProviderConnectionBody(body, ['id', 'provider', 'apiKey', 'accountId']);
    const provider = typeof body.provider === 'string' ? body.provider.trim() : '';
    if (!Object.hasOwn(PROVIDERS, provider)) throw new Error('provider_not_supported');
    const apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
    if (apiKey.length < 8 || apiKey.length > 1024 || /[\r\n]/.test(apiKey)) throw new Error('api_key_invalid');
    const hasAccountId = Object.hasOwn(body, 'accountId');
    if (provider !== 'cloudflare' && hasAccountId) throw new Error('provider_account_context_not_supported');
    if (hasAccountId && (typeof body.accountId !== 'string' || !/^[a-f0-9]{32}$/i.test(body.accountId))) {
      throw new Error('provider_account_id_invalid');
    }
    if (body.id !== undefined && (typeof body.id !== 'string' || !PROVIDER_CONNECTION_ID.test(body.id))) {
      throw new Error('provider_connection_id_invalid');
    }
    if (!env.VAULT_ENCRYPTION_KEY) throw new Error('vault_encryption_key_not_configured');
    if (!env.PROVIDER_FINGERPRINT_KEYRING) throw new Error('provider_fingerprint_keyring_not_configured');

    const existing = body.id ? await readProviderConnection(env, body.id) : null;
    if (body.id && !existing) throw new Error('provider_connection_not_found');
    if (existing && existing.provider !== provider) throw new Error('provider_connection_provider_immutable');

    const keyring = parseProviderFingerprintKeyring(String(env.PROVIDER_FINGERPRINT_KEYRING), env.VAULT_ENCRYPTION_KEY);
    const fingerprintCandidates = await fingerprintCredentialCandidates(apiKey, provider, keyring);
    const activeFingerprint = fingerprintCandidates.find((item) => item.keyVersion === keyring.activeKeyVersion);
    if (!activeFingerprint) throw new Error('provider_fingerprint_keyring_invalid');
    const credentialUnchanged = Boolean(existing && fingerprintCandidates.some((item) =>
      item.keyVersion === existing.credentialFingerprint.keyVersion && item.value === existing.credentialFingerprint.value
    ));

    let providerContext = existing?.providerContext;
    if (provider === 'cloudflare') {
      if (!credentialUnchanged && !hasAccountId) throw new Error('provider_account_id_required');
      if (hasAccountId) {
        if (credentialUnchanged && existing?.providerContext?.encryptedAccountId) {
          const previousAccountId = await decryptApiKey(existing.providerContext.encryptedAccountId, env.VAULT_ENCRYPTION_KEY);
          if (previousAccountId === body.accountId) {
            return jsonResponse(200, {
              saved: false,
              disposition: 'unchanged',
              connection: publicProviderConnection(existing)
            });
          }
        }
        providerContext = {
          kind: 'cloudflare_account',
          encryptedAccountId: await encryptApiKey(body.accountId, env.VAULT_ENCRYPTION_KEY)
        };
      } else if (credentialUnchanged) {
        return jsonResponse(200, {
          saved: false,
          disposition: 'unchanged',
          connection: publicProviderConnection(existing)
        });
      }
    } else if (credentialUnchanged) {
      return jsonResponse(200, {
        saved: false,
        disposition: 'unchanged',
        connection: publicProviderConnection(existing)
      });
    }

    const now = new Date(Math.max(Date.now(), existing ? Date.parse(existing.updatedAt) + 1 : 0)).toISOString();
    const encryptedCredential = credentialUnchanged
      ? existing.encryptedCredential
      : await encryptApiKey(apiKey, env.VAULT_ENCRYPTION_KEY);
    const record = credentialUnchanged
      ? { ...existing, providerContext, updatedAt: now }
      : createProviderConnectionRecord({
          id: existing?.id || crypto.randomUUID(),
          provider,
          encryptedCredential,
          credentialFingerprint: activeFingerprint,
          providerContext,
          createdAt: existing?.createdAt || now
        });
    // A changed credential invalidates all previously attached provider principals.
    if (!credentialUnchanged) record.providerPrincipalRefs = [];
    record.updatedAt = now;
    const saved = await providerConnectionRegistryRequest(env, '/registry/v1/provider-connection/upsert', {
      record,
      fingerprintCandidates,
      expectedUpdatedAt: existing?.updatedAt ?? null
    });
    return jsonResponse(200, {
      saved: true,
      disposition: saved.disposition,
      connection: publicProviderConnection(record)
    });
  }

  if (path === '/owner/provider-connections/delete') {
    assertProviderConnectionBody(body, ['id']);
    if (typeof body.id !== 'string' || !PROVIDER_CONNECTION_ID.test(body.id)) throw new Error('provider_connection_id_invalid');
    const existing = await readProviderConnection(env, body.id);
    if (!existing) throw new Error('provider_connection_not_found');
    await providerConnectionRegistryRequest(env, '/registry/v1/record/delete', {
      type: 'providerConnection', identity: { id: body.id }
    });
    return jsonResponse(200, { deleted: true, id: body.id });
  }

  if (path === '/owner/provider-connections/link-principal' || path === '/owner/provider-connections/unlink-principal') {
    assertProviderConnectionBody(body, ['connectionId', 'principalId']);
    if (typeof body.connectionId !== 'string' || !PROVIDER_CONNECTION_ID.test(body.connectionId)) throw new Error('provider_connection_id_invalid');
    if (typeof body.principalId !== 'string' || !PROVIDER_CONNECTION_ID.test(body.principalId)) throw new Error('provider_principal_id_invalid');
    const connection = await readProviderConnection(env, body.connectionId);
    if (!connection) throw new Error('provider_connection_not_found');
    const principal = await readProviderPrincipal(env, body.principalId);
    if (!principal) throw new Error('provider_principal_not_found');
    const operation = path.endsWith('/link-principal') ? 'link' : 'unlink';
    if (operation === 'link') {
      const checkedAt = new Date(Math.max(Date.now(), Date.parse(connection.updatedAt) + 1, Date.parse(principal.verifiedAt))).toISOString();
      linkProviderPrincipal(connection, principal, checkedAt);
    }
    const expectedUpdatedAt = connection.updatedAt;
    const proposedUpdatedAt = new Date(Math.max(Date.now(), Date.parse(connection.updatedAt) + 1, Date.parse(principal.verifiedAt))).toISOString();
    const saved = await providerConnectionRegistryRequest(env, '/registry/v1/provider-connection/principal-link', {
      connectionId: connection.id, principalId: principal.id, operation, expectedUpdatedAt, proposedUpdatedAt
    });
    return jsonResponse(200, { saved: saved.disposition !== 'unchanged', disposition: saved.disposition, connection: publicProviderConnection(saved.record) });
  }

  return jsonResponse(404, { error: 'route_not_found' });
}

async function handleOwnerProviderPrincipalRoute(path, body, env) {
  if (path === '/owner/provider-principals/list') {
    assertProviderPrincipalBody(body, ['limit', 'cursor']);
    const limit = body.limit === undefined ? 50 : body.limit;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new Error('provider_principal_page_limit_invalid');
    if (body.cursor !== undefined && body.cursor !== null &&
        (typeof body.cursor !== 'string' || !body.cursor.startsWith('providerPrincipal:v1:') || body.cursor.length > 400)) {
      throw new Error('provider_principal_cursor_invalid');
    }
    const page = await providerConnectionRegistryRequest(env, '/registry/v1/records/list', {
      type: 'providerPrincipal', limit, cursor: body.cursor ?? null
    });
    return jsonResponse(200, {
      principals: page.records.map(publicProviderPrincipal),
      nextCursor: page.nextCursor
    });
  }

  if (path === '/owner/provider-principals/save') {
    assertProviderPrincipalBody(body, ['provider', 'scopeType', 'scopeIdentifier', 'acknowledgeVerified']);
    const provider = typeof body.provider === 'string' ? body.provider.trim() : '';
    if (!Object.hasOwn(PROVIDERS, provider)) throw new Error('provider_not_supported');
    const scopeType = typeof body.scopeType === 'string' ? body.scopeType.trim() : '';
    if (!PROVIDER_PRINCIPAL_SCOPES.has(scopeType)) throw new Error('provider_principal_scope_invalid');
    if (body.acknowledgeVerified !== true) throw new Error('provider_principal_verification_ack_required');
    const scopeIdentifier = typeof body.scopeIdentifier === 'string' ? body.scopeIdentifier.trim() : '';
    if (!scopeIdentifier || scopeIdentifier.length > 1024 || /[\u0000-\u001f\u007f]/.test(scopeIdentifier)) {
      throw new Error('provider_principal_identifier_invalid');
    }
    if (!env.VAULT_ENCRYPTION_KEY) throw new Error('vault_encryption_key_not_configured');
    if (!env.PROVIDER_FINGERPRINT_KEYRING) throw new Error('provider_fingerprint_keyring_not_configured');

    const keyring = parseProviderFingerprintKeyring(String(env.PROVIDER_FINGERPRINT_KEYRING), env.VAULT_ENCRYPTION_KEY);
    const fingerprintCandidates = await fingerprintPrincipalScopeCandidates(scopeIdentifier, provider, scopeType, keyring);
    const activeFingerprint = fingerprintCandidates.find((item) => item.keyVersion === keyring.activeKeyVersion);
    if (!activeFingerprint) throw new Error('provider_fingerprint_keyring_invalid');
    const now = new Date().toISOString();
    const record = createProviderPrincipalRecord({
      id: crypto.randomUUID(), provider, scopeType, scopeFingerprint: activeFingerprint,
      identitySource: 'owner_verified', confidence: 'high', verifiedAt: now, createdAt: now, updatedAt: now
    });
    const saved = await providerConnectionRegistryRequest(env, '/registry/v1/provider-principal/upsert', {
      record, fingerprintCandidates
    });
    return jsonResponse(200, {
      saved: saved.disposition === 'created',
      disposition: saved.disposition,
      principal: publicProviderPrincipal(saved.record)
    });
  }

  return jsonResponse(404, { error: 'route_not_found' });
}

async function handleOwnerProviderDirectoryRoute(path, body) {
  if (path !== '/owner/provider-directory/list') return jsonResponse(404, { error: 'route_not_found' });
  assertProviderConnectionBody(body, ['query']);
  const result = listProviderDirectory({ query: body.query ?? '' });
  return jsonResponse(200, result);
}

function publicProviderModelDefinition(record) {
  return {
    id: record.id,
    provider: record.provider,
    providerModelId: record.providerModelId,
    displayName: record.displayName,
    catalogVersion: record.catalogVersion,
    contextLength: record.contextLength,
    inputModalities: [...record.inputModalities],
    outputModalities: [...record.outputModalities],
    declaredCapabilities: [...record.declaredCapabilities],
    modelLifecycleStatus: record.modelLifecycleStatus,
    firstDiscoveredAt: record.firstDiscoveredAt,
    lastDiscoveredAt: record.lastDiscoveredAt
  };
}

function safeProviderModelDiscoveryError(error) {
  const message = String(error?.message || '');
  return /^(?:registry|provider_model|cloudflare_model_search|openrouter_catalog|provider_directory|provider_connection|vault|encrypted_key)_[a-z0-9_]+$/.test(message)
    ? message
    : 'provider_model_discovery_failed';
}

async function handleOwnerProviderModelDefinitionRoute(path, body, env) {
  if (path === '/owner/provider-model-definitions/preview-cloudflare') {
    assertProviderConnectionBody(body, ['providerConnectionId']);
    if (typeof body.providerConnectionId !== 'string' ||
        !PROVIDER_CONNECTION_ID.test(body.providerConnectionId)) {
      throw new Error('provider_connection_id_invalid');
    }
    const connection = await readProviderConnection(env, body.providerConnectionId);
    if (!connection) return jsonResponse(404, { error: 'provider_connection_not_found' });
    if (connection.provider !== 'cloudflare') {
      return jsonResponse(400, { error: 'provider_connection_provider_mismatch' });
    }
    if (!env.VAULT_ENCRYPTION_KEY) throw new Error('vault_encryption_key_not_configured');
    if (!connection.encryptedCredential) throw new Error('encrypted_key_format_invalid');
    if (connection.providerContext?.kind !== 'cloudflare_account' ||
        !connection.providerContext.encryptedAccountId) {
      return jsonResponse(409, { error: 'provider_account_context_missing' });
    }
    try {
      const [apiToken, accountId] = await Promise.all([
        decryptApiKey(connection.encryptedCredential, env.VAULT_ENCRYPTION_KEY),
        decryptApiKey(connection.providerContext.encryptedAccountId, env.VAULT_ENCRYPTION_KEY)
      ]);
      if (!/^[a-f0-9]{32}$/i.test(accountId)) throw new Error('cloudflare_model_search_account_context_invalid');
      const remaining = PROVIDER_MODEL_DISCOVERY_RUN_BUDGET_MS;
      const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(Math.min(25_000, remaining))
        : undefined;
      const preview = await fetchCloudflareModelSearchPreview({
        accountId,
        apiToken,
        signal,
        maxDurationMs: Math.min(25_000, remaining)
      });
      return jsonResponse(200, {
        ...preview,
        providerConnectionId: connection.id,
        warning: 'Observed account metadata only. Canonical model identity and provider-global scope are unverified. No Registry, access, billing, entitlement, quota, test, activation, default, or routing records were written.'
      });
    } catch (error) {
      const code = safeProviderModelDiscoveryError(error);
      return jsonResponse(502, { error: code });
    }
  }

  if (path === '/owner/provider-model-definitions/sync-openrouter-catalog') {
    assertProviderConnectionBody(body, ['providerConnectionId']);
    if (typeof body.providerConnectionId !== 'string' || !PROVIDER_CONNECTION_ID.test(body.providerConnectionId)) {
      throw new Error('provider_connection_id_invalid');
    }
    const connection = await readProviderConnection(env, body.providerConnectionId);
    if (!connection) return jsonResponse(404, { error: 'provider_connection_not_found' });
    if (connection.provider !== 'openrouter') throw new Error('provider_connection_provider_mismatch');
    if (!env.VAULT_ENCRYPTION_KEY || !connection.encryptedCredential) throw new Error('encrypted_key_format_invalid');
    const apiKey = await decryptApiKey(connection.encryptedCredential, env.VAULT_ENCRYPTION_KEY);
    const deadline = Date.now() + PROVIDER_MODEL_DISCOVERY_RUN_BUDGET_MS;
    const counts = { observed: 0, pricingObserved: 0, zeroPriceObservations: 0, created: 0, updated: 0, stale: 0, unchanged: 0 };
    let persisted = 0;
    const partial = (reason) => jsonResponse(207, {
      status: 'partial', provider: 'openrouter', providerConnectionId: connection.id, ...counts, reason,
      retryable: true, resumeFromStart: true, nextCursor: null
    });
    try {
      const remaining = deadline - Date.now();
      if (remaining <= 0) return partial('openrouter_catalog_run_budget_exhausted');
      const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(Math.max(1, Math.min(PROVIDER_MODEL_DISCOVERY_RUN_BUDGET_MS, remaining)))
        : undefined;
      const catalog = await fetchOpenRouterPublicModelCatalog({ apiKey, signal });
      if (!catalog || !Array.isArray(catalog.models) || catalog.models.length > 5000 || catalog.pagination?.complete !== true) {
        throw new Error('openrouter_catalog_schema_invalid');
      }
      counts.observed = catalog.models.length;
      counts.pricingObserved = catalog.pricingObserved;
      counts.zeroPriceObservations = catalog.zeroPriceObservations;
      for (let offset = 0; offset < catalog.models.length; offset += 200) {
        if (Date.now() >= deadline) return partial('openrouter_catalog_run_budget_exhausted');
        const models = catalog.models.slice(offset, offset + 200);
        const saved = await providerModelDefinitionBatchRegistryRequest(env, { provider: 'openrouter', models });
        if (!Array.isArray(saved.records) || saved.records.length !== models.length) {
          throw new Error('openrouter_catalog_storage_response_invalid');
        }
        counts.created += Number(saved.created || 0);
        counts.updated += Number(saved.updated || 0);
        counts.stale += Number(saved.stale || 0);
        counts.unchanged += Number(saved.unchanged || 0);
        persisted += models.length;
      }
      return jsonResponse(200, { status: 'completed', provider: 'openrouter', providerConnectionId: connection.id, ...counts, paginationComplete: true, nextCursor: null });
    } catch (error) {
      const code = safeProviderModelDiscoveryError(error);
      const hasPersisted = persisted > 0;
      return jsonResponse(hasPersisted ? 207 : 502, {
        status: hasPersisted ? 'partial' : 'failed', provider: 'openrouter', providerConnectionId: connection.id, ...counts,
        error: code, retryable: hasPersisted, resumeFromStart: hasPersisted, nextCursor: null
      });
    }
  }

  if (path === '/owner/provider-model-definitions/list') {
    assertProviderConnectionBody(body, ['limit', 'cursor', 'provider']);
    const limit = body.limit === undefined ? 50 : body.limit;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      throw new Error('provider_model_definition_page_limit_invalid');
    }
    if (body.provider !== undefined &&
        (typeof body.provider !== 'string' || !Object.hasOwn(PROVIDERS, body.provider))) {
      throw new Error('provider_not_supported');
    }
    if (body.cursor !== undefined && body.cursor !== null &&
        (typeof body.cursor !== 'string' ||
         !body.cursor.startsWith('providerModelDefinition:v1:') || body.cursor.length > 400)) {
      throw new Error('provider_model_definition_cursor_invalid');
    }

    const page = await providerConnectionRegistryRequest(env, '/registry/v1/records/list', {
      type: 'providerModelDefinition', limit, cursor: body.cursor ?? null
    });
    const records = body.provider
      ? page.records.filter((record) => record.provider === body.provider)
      : page.records;
    return jsonResponse(200, {
      models: records.map(publicProviderModelDefinition),
      nextCursor: page.nextCursor
    });
  }

  if (path === '/owner/provider-model-definitions/discover') {
    assertProviderConnectionBody(body, ['providerConnectionId']);
    if (typeof body.providerConnectionId !== 'string' ||
        !PROVIDER_CONNECTION_ID.test(body.providerConnectionId)) {
      throw new Error('provider_connection_id_invalid');
    }

    const connection = await readProviderConnection(env, body.providerConnectionId);
    if (!connection) return jsonResponse(404, { error: 'provider_connection_not_found' });

    const deadline = Date.now() + PROVIDER_MODEL_DISCOVERY_RUN_BUDGET_MS;
    const counts = {
      discovered: 0,
      skippedAccountSpecific: 0,
      modelDefinitions: { created: 0, updated: 0, stale: 0, unchanged: 0 },
      connectionModelAccess: { created: 0, updated: 0, unchanged: 0 }
    };
    let persistedModelDefinitions = 0;

    const partial = (reason) => jsonResponse(207, {
      status: 'partial',
      provider: connection.provider,
      providerConnectionId: connection.id,
      ...counts,
      reason,
      retryable: true,
      resumeFromStart: true,
      nextCursor: null
    });

    try {
      if (!env.VAULT_ENCRYPTION_KEY) throw new Error('vault_encryption_key_not_configured');
      if (!connection.encryptedCredential) throw new Error('encrypted_key_format_invalid');
      const apiKey = await decryptApiKey(connection.encryptedCredential, env.VAULT_ENCRYPTION_KEY);
      const remainingBeforeFetch = deadline - Date.now();
      if (remainingBeforeFetch <= 0) return partial('discovery_run_budget_exhausted');

      const requestTimeoutMs = Math.max(1, Math.min(20_000, remainingBeforeFetch));
      const signal = typeof AbortSignal !== 'undefined' &&
          typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(requestTimeoutMs)
        : undefined;
      const discovery = await fetchProviderModelCatalog(connection.provider, apiKey, { signal });

      if (!discovery || !Array.isArray(discovery.models) ||
          discovery.models.length > 5000 || discovery.pagination?.complete !== true) {
        throw new Error('provider_model_catalog_schema_invalid');
      }

      counts.discovered = discovery.models.length;
      counts.skippedAccountSpecific = discovery.skippedAccountSpecific;

      const modelRecords = [];
      for (let offset = 0; offset < discovery.models.length; offset += 200) {
        if (Date.now() >= deadline) return partial('discovery_run_budget_exhausted');
        const models = discovery.models.slice(offset, offset + 200);
        const saved = await providerModelDefinitionBatchRegistryRequest(env, {
          provider: connection.provider,
          models
        });
        if (!Array.isArray(saved.records) || saved.records.length !== models.length) {
          throw new Error('provider_model_definition_storage_response_invalid');
        }
        counts.modelDefinitions.created += Number(saved.created || 0);
        counts.modelDefinitions.updated += Number(saved.updated || 0);
        counts.modelDefinitions.stale += Number(saved.stale || 0);
        counts.modelDefinitions.unchanged += Number(saved.unchanged || 0);
        persistedModelDefinitions += models.length;
        modelRecords.push(...saved.records);
      }

      const accessIsConnectionScoped =
        discovery.accessObservation?.scope === 'providerConnection' &&
        discovery.accessObservation?.availability === 'available' &&
        discovery.accessObservation?.accessSource === 'provider_api';

      if (accessIsConnectionScoped && modelRecords.length > 0) {
        for (let offset = 0; offset < modelRecords.length; offset += 200) {
          if (Date.now() >= deadline) return partial('discovery_run_budget_exhausted');
          const models = modelRecords.slice(offset, offset + 200).map((record) => ({
            providerModelDefinitionId: record.id,
            providerModelId: record.providerModelId
          }));
          const accessSaved = await connectionModelAccessDiscoveryBatchRegistryRequest(env, {
            providerConnectionId: connection.id,
            provider: connection.provider,
            observedAt: discovery.accessObservation.observedAt,
            models
          });
          counts.connectionModelAccess.created += Number(accessSaved.created || 0);
          counts.connectionModelAccess.updated += Number(accessSaved.updated || 0);
          counts.connectionModelAccess.unchanged += Number(accessSaved.unchanged || 0);
        }
      }

      return jsonResponse(200, {
        status: 'completed',
        provider: connection.provider,
        providerConnectionId: connection.id,
        ...counts,
        paginationComplete: true,
        nextCursor: null
      });
    } catch (error) {
      const code = safeProviderModelDiscoveryError(error);
      const hasPersisted = persistedModelDefinitions > 0;
      return jsonResponse(hasPersisted ? 207 : 502, {
        status: hasPersisted ? 'partial' : 'failed',
        provider: connection.provider,
        providerConnectionId: connection.id,
        ...counts,
        error: code,
        retryable: hasPersisted,
        resumeFromStart: hasPersisted,
        nextCursor: null
      });
    }
  }

  return jsonResponse(404, { error: 'route_not_found' });
}

async function handleOwnerRoute(path, request, env) {
  await authorizeOwner(request, env);
  const body = await readJsonBody(request);
  if (path === '/owner/provider-directory/list') return handleOwnerProviderDirectoryRoute(path, body);
  if (path.startsWith('/owner/provider-model-definitions/')) return handleOwnerProviderModelDefinitionRoute(path, body, env);
  if (path.startsWith('/owner/provider-principals/')) return handleOwnerProviderPrincipalRoute(path, body, env);
  if (path.startsWith('/owner/provider-connections/')) return handleOwnerProviderConnectionRoute(path, body, env);
  const registry = await loadRegistry(env);

  if (path === '/owner/models/list') return jsonResponse(200, publicList(registry));

  if (path === '/owner/policy/paid') {
    if (typeof body.enabled !== 'boolean') throw new Error('paid_policy_invalid');
    registry.allowPaidModels = body.enabled;
    if (!body.enabled) {
      registry.allowPaidFallbacks = false;
      for (const model of registry.models) {
        if (getModelCostTier(model) !== 'free') model.active = false;
      }
      const currentDefault = registry.models.find((model) => model.id === registry.defaultModelId);
      if (currentDefault && getModelCostTier(currentDefault) !== 'free') registry.defaultModelId = null;
    }
    await saveRegistry(env, registry);
    return jsonResponse(200, { saved: true, ...publicList(registry) });
  }

  if (path === '/owner/policy/paid-fallbacks') {
    if (typeof body.enabled !== 'boolean') throw new Error('paid_fallback_policy_invalid');
    if (body.enabled && registry.allowPaidModels !== true) throw new Error('paid_models_disabled');
    registry.allowPaidFallbacks = body.enabled;
    await saveRegistry(env, registry);
    return jsonResponse(200, { saved: true, ...publicList(registry) });
  }

  if (path === '/owner/policy/premium-access') {
    if (typeof body.enabled !== 'boolean') throw new Error('premium_access_policy_invalid');
    registry.allowPremiumModels = body.enabled;
    await saveRegistry(env, registry);
    return jsonResponse(200, { saved: true, ...publicList(registry) });
  }

  if (path === '/owner/models/tiers') {
    const model = findModel(registry, String(body.id || ''));
    if (body.billingTier !== undefined) {
      if (body.billingTier !== 'free' && body.billingTier !== 'paid') throw new Error('billing_tier_invalid');
      model.billingTier = body.billingTier;
    }
    if (body.accessTier !== undefined) {
      if (body.accessTier !== 'free' && body.accessTier !== 'premium') throw new Error('access_tier_invalid');
      model.accessTier = body.accessTier;
    }
    if (body.billingTier === undefined && body.accessTier === undefined) throw new Error('model_tier_update_invalid');
    if (getModelCostTier(model) !== 'free' && registry.allowPaidModels !== true) {
      model.active = false;
      if (registry.defaultModelId === model.id) registry.defaultModelId = null;
    }
    await saveRegistry(env, registry);
    return jsonResponse(200, { saved: true, model: toPublicModel(model, registry.defaultModelId, registry), ...publicList(registry) });
  }

  if (path === '/owner/models/save') {
    const normalized = validateModelInput(body, { requireApiKey: !body.id });
    const model = body.id ? registry.models.find((item) => item.id === body.id) : null;
    if (body.id && !model) throw new Error('model_not_found');
    if (!model && registry.models.length >= 20) throw new Error('model_limit_reached');
    const providerChanged = Boolean(model && model.provider !== normalized.provider);
    // An encrypted credential belongs to its original provider. Never carry it
    // across provider changes: require a fresh key for the new provider.
    if (providerChanged && !normalized.apiKey) throw new Error('api_key_required');
    const encryptedKey = normalized.apiKey
      ? await encryptApiKey(normalized.apiKey, env.VAULT_ENCRYPTION_KEY)
      : model?.encryptedKey;
    if (!encryptedKey) throw new Error('api_key_required');
    const billingTier = body.billingTier === undefined && model &&
      model.provider === normalized.provider && model.modelId === normalized.modelId
      ? getModelCostTier(model)
      : normalized.billingTier;
    const accessTier = body.accessTier === undefined && model
      ? (model.accessTier === 'premium' ? 'premium' : 'free')
      : normalized.accessTier;
    const now = new Date().toISOString();
    const saved = {
      id: model?.id || crypto.randomUUID(),
      provider: normalized.provider,
      label: normalized.label,
      modelId: normalized.modelId,
      billingTier,
      accessTier,
      encryptedKey,
      active: false,
      cooldownUntil: null,
      createdAt: model?.createdAt || now,
      updatedAt: now,
      lastTest: null
    };
    registry.models = model
      ? registry.models.map((item) => item.id === saved.id ? saved : item)
      : [...registry.models, saved];
    if (registry.defaultModelId === saved.id) registry.defaultModelId = null;
    await saveRegistry(env, registry);
    return jsonResponse(200, { saved: true, model: toPublicModel(saved, registry.defaultModelId, registry) });
  }

  if (path === '/owner/models/test') {
    const model = findModel(registry, String(body.id || ''));
    if (!isModelAllowedByPolicy(model, registry)) throw new Error('paid_models_disabled');
    const providerQuota = await consumeQuota(env, { type: 'provider' });
    if (!providerQuota.allowed) throw new Error(providerQuota.code || 'chat_gateway_daily_limit_reached');
    const result = await probeModel(model, env);
    model.lastTest = { ...result, checkedAt: new Date().toISOString() };
    if (!result.ok) {
      model.active = false;
      if (registry.defaultModelId === model.id) registry.defaultModelId = null;
    } else {
      model.cooldownUntil = null;
    }
    await saveRegistry(env, registry);
    return jsonResponse(200, {
      ...result,
      checkedAt: model.lastTest.checkedAt,
      model: toPublicModel(model, registry.defaultModelId, registry)
    });
  }

  if (path === '/owner/models/default') {
    const model = findModel(registry, String(body.id || ''));
    if (!isModelAllowedByPolicy(model, registry)) throw new Error('paid_models_disabled');
    if (!isModelReadyForActivation(model)) throw new Error('model_requires_successful_test_within_24h');
    model.active = true;
    registry.defaultModelId = model.id;
    await saveRegistry(env, registry);
    return jsonResponse(200, { saved: true, ...publicList(registry) });
  }

  if (path === '/owner/models/clear-default') {
    const model = findModel(registry, String(body.id || ''));
    if (registry.defaultModelId !== model.id) throw new Error('model_not_default');
    registry.defaultModelId = null;
    await saveRegistry(env, registry);
    return jsonResponse(200, { saved: true, ...publicList(registry) });
  }

  if (path === '/owner/models/toggle') {
    const model = findModel(registry, String(body.id || ''));
    const active = body.active === true;
    if (active && !isModelAllowedByPolicy(model, registry)) throw new Error('paid_models_disabled');
    if (active && !isModelReadyForActivation(model)) throw new Error('model_requires_successful_test_within_24h');
    model.active = active;
    if (!active && registry.defaultModelId === model.id) registry.defaultModelId = null;
    await saveRegistry(env, registry);
    return jsonResponse(200, { saved: true, ...publicList(registry) });
  }

  if (path === '/owner/models/delete') {
    const id = String(body.id || '');
    findModel(registry, id);
    registry.models = registry.models.filter((item) => item.id !== id);
    if (registry.defaultModelId === id) registry.defaultModelId = null;
    await saveRegistry(env, registry);
    return jsonResponse(200, { deleted: true, ...publicList(registry) });
  }

  return jsonResponse(404, { error: 'route_not_found' });
}

const REGISTRY_INDEX_PREFIXES = Object.freeze([
  'providerConnectionIndex:v1:',
  'providerPrincipalIndex:v1:',
  'providerModelIndex:v1:',
  'connectionModelAccessIndex:v1:',
  'quotaBucketBindingSubjectIndex:v1:',
  'quotaBucketBindingBucketIndex:v1:',
  'quotaReservationIndex:v1:',
  'routerActivityIndex:v1:'
]);
const MAX_REGISTRY_STORAGE_RECORDS = 5000;
const MAX_REGISTRY_PAGE_SIZE = 200;
const MAX_REGISTRY_INTERNAL_BODY_BYTES = 2 * 1024 * 1024;
const MAX_MODEL_DEFINITION_BATCH_SIZE = 200;
const MAX_CONNECTION_MODEL_ACCESS_BATCH_SIZE = 200;

async function readRegistryInternalBody(request) {
  try {
    const body = await request.json();
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

async function readRegistryInternalBatchBody(request) {
  const contentType = request.headers.get('Content-Type') || '';
  if (!/^application\/json(?:\s*;|$)/i.test(contentType)) return null;

  const declaredLength = request.headers.get('Content-Length');
  if (declaredLength !== null) {
    if (!/^\d+$/.test(declaredLength)) return null;
    if (Number(declaredLength) > MAX_REGISTRY_INTERNAL_BODY_BYTES) return null;
  }

  const reader = request.body?.getReader();
  if (!reader) return null;

  const chunks = [];
  let total = 0;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      total += value.byteLength;
      if (total > MAX_REGISTRY_INTERNAL_BODY_BYTES) {
        try { await reader.cancel(); } catch {}
        return null;
      }

      chunks.push(value);
    }
  } catch {
    try { await reader.cancel(); } catch {}
    return null;
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let body;
  try {
    body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(merged));
  } catch {
    return null;
  }

  return body && typeof body === 'object' && !Array.isArray(body)
    ? body
    : null;
}


function validateProviderConnectionFingerprintCandidates(record, candidates) {
  if (!Array.isArray(candidates) || candidates.length < 1 || candidates.length > 8) {
    throw new Error('registry_connection_fingerprint_candidates_invalid');
  }
  const versions = new Set();
  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate) ||
        Object.keys(candidate).some((key) => !['algorithm', 'keyVersion', 'value'].includes(key)) ||
        candidate.algorithm !== 'HMAC-SHA-256' || typeof candidate.keyVersion !== 'string' ||
        !/^[A-Za-z0-9._-]{1,40}$/.test(candidate.keyVersion) ||
        typeof candidate.value !== 'string' || !/^[a-f0-9]{64}$/.test(candidate.value) ||
        versions.has(candidate.keyVersion)) {
      throw new Error('registry_connection_fingerprint_candidates_invalid');
    }
    versions.add(candidate.keyVersion);
  }
  const current = record.credentialFingerprint;
  if (!candidates.some((candidate) =>
    candidate.keyVersion === current.keyVersion && candidate.value === current.value
  )) throw new Error('registry_connection_fingerprint_candidates_invalid');
  return candidates;
}

function validateProviderPrincipalFingerprintCandidates(record, candidates) {
  if (!Array.isArray(candidates) || candidates.length < 1 || candidates.length > 8) {
    throw new Error('registry_principal_fingerprint_candidates_invalid');
  }
  const versions = new Set();
  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate) ||
        Object.keys(candidate).some((key) => !['algorithm', 'keyVersion', 'value'].includes(key)) ||
        candidate.algorithm !== 'HMAC-SHA-256' || typeof candidate.keyVersion !== 'string' ||
        !/^[A-Za-z0-9._-]{1,40}$/.test(candidate.keyVersion) ||
        typeof candidate.value !== 'string' || !/^[a-f0-9]{64}$/.test(candidate.value) ||
        versions.has(candidate.keyVersion)) {
      throw new Error('registry_principal_fingerprint_candidates_invalid');
    }
    versions.add(candidate.keyVersion);
  }
  const current = record.scopeFingerprint;
  if (!candidates.some((candidate) =>
    candidate.keyVersion === current.keyVersion && candidate.value === current.value
  )) throw new Error('registry_principal_fingerprint_candidates_invalid');
  return candidates;
}

function registryInternalError(error) {
  const raw = String(error?.message || 'registry_operation_failed');
  const code = /^registry_[a-z0-9_]+$/.test(raw) ? raw : 'registry_operation_failed';
  const conflictCodes = new Set([
    'registry_index_corrupt',
    'registry_record_key_mismatch',
    'registry_connection_fingerprint_conflict',
    'registry_connection_write_conflict',
    'registry_principal_fingerprint_key_version_missing',
    'provider_connection_write_conflict',
    'registry_model_identity_conflict',
    'registry_model_identity_immutable',
    'registry_model_access_connection_not_found',
    'registry_model_access_model_not_found',
    'registry_model_access_provider_mismatch',
    'registry_model_access_references_connection',
    'registry_model_access_references_model',
    'registry_model_access_provider_immutable',
    'registry_model_access_identity_conflict',
    'registry_model_access_identity_immutable',
    'registry_model_access_references_quota_binding',
    'registry_model_access_references_provider_quota',
    'registry_model_access_quota_binding_subject_not_found',
    'registry_model_access_provider_quota_scope_not_found',
    'registry_model_access_provider_quota_provider_mismatch'
  ]);
  const status = code === 'registry_rebuild_limit_exceeded' ? 413
    : code === 'registry_storage_list_unavailable' ? 503
      : conflictCodes.has(code) ? 409
        : 400;
  return jsonResponse(status, { error: code });
}

function listRegistryStorageEntries(kv, options) {
  if (!kv || typeof kv.list !== 'function') throw new Error('registry_storage_list_unavailable');
  const result = kv.list(options);
  if (result && typeof result.then === 'function') throw new Error('registry_storage_list_unavailable');
  if (!result || typeof result[Symbol.iterator] !== 'function') throw new Error('registry_storage_list_unavailable');
  return Array.from(result, (entry) => entry);
}

function validateStoredRegistryRecord(key, type, record) {
  validateVersionedRegistryRecord(record);
  if (record.type !== type || registryRecordStorageKey(type, record) !== key) {
    throw new Error('registry_record_key_mismatch');
  }
  return record;
}

function listValidatedRegistryRecords(kv, type) {
  const entries = listRegistryStorageEntries(kv, {
    prefix: registryRecordStoragePrefix(type),
    limit: MAX_REGISTRY_STORAGE_RECORDS + 1
  });
  if (entries.length > MAX_REGISTRY_STORAGE_RECORDS) {
    throw new Error('registry_rebuild_limit_exceeded');
  }
  return entries.map(([key, record]) =>
    validateStoredRegistryRecord(key, type, record)
  );
}

function assertUniqueProviderModelIdentity(kv, record, recordKey) {
  const entries = listRegistryStorageEntries(kv, {
    prefix: registryRecordStoragePrefix('providerModelDefinition'),
    limit: MAX_REGISTRY_STORAGE_RECORDS + 1
  });

  if (entries.length > MAX_REGISTRY_STORAGE_RECORDS) {
    throw new Error('registry_rebuild_limit_exceeded');
  }

  for (const [existingKey, existingValue] of entries) {
    const existing = validateStoredRegistryRecord(
      existingKey, 'providerModelDefinition', existingValue
    );

    if (existingKey !== recordKey &&
        existing.provider === record.provider &&
        existing.providerModelId === record.providerModelId) {
      throw new Error('registry_model_identity_conflict');
    }
  }
}

function assertConnectionModelAccessReferences(kv, access) {
  const connectionKey = registryRecordStorageKey(
    'providerConnection', { id: access.providerConnectionId }
  );
  const modelKey = registryRecordStorageKey(
    'providerModelDefinition', { id: access.providerModelDefinitionId }
  );

  const connectionRaw = kv.get(connectionKey);
  if (connectionRaw === undefined) {
    throw new Error('registry_model_access_connection_not_found');
  }

  const modelRaw = kv.get(modelKey);
  if (modelRaw === undefined) {
    throw new Error('registry_model_access_model_not_found');
  }

  const connection = validateStoredRegistryRecord(
    connectionKey, 'providerConnection', connectionRaw
  );
  const model = validateStoredRegistryRecord(
    modelKey, 'providerModelDefinition', modelRaw
  );

  if (connection.provider !== model.provider) {
    throw new Error('registry_model_access_provider_mismatch');
  }
}

function assertUniqueConnectionModelAccessId(kv, access, accessKey) {
  const entries = listRegistryStorageEntries(kv, {
    prefix: registryRecordStoragePrefix('connectionModelAccess'),
    limit: MAX_REGISTRY_STORAGE_RECORDS + 1
  });

  if (entries.length > MAX_REGISTRY_STORAGE_RECORDS) {
    throw new Error('registry_rebuild_limit_exceeded');
  }

  for (const [existingKey, existingValue] of entries) {
    const existing = validateStoredRegistryRecord(
      existingKey, 'connectionModelAccess', existingValue
    );

    if (existingKey !== accessKey && existing.id === access.id) {
      throw new Error('registry_model_access_identity_conflict');
    }
  }
}

function findConnectionModelAccessById(kv, accessId) {
  const entries = listRegistryStorageEntries(kv, {
    prefix: registryRecordStoragePrefix('connectionModelAccess'),
    limit: MAX_REGISTRY_STORAGE_RECORDS + 1
  });

  if (entries.length > MAX_REGISTRY_STORAGE_RECORDS) {
    throw new Error('registry_rebuild_limit_exceeded');
  }

  let found = null;

  for (const [key, value] of entries) {
    const access = validateStoredRegistryRecord(
      key, 'connectionModelAccess', value
    );

    if (access.id === accessId) {
      if (found) {
        throw new Error('registry_model_access_identity_conflict');
      }
      found = access;
    }
  }

  return found;
}

function assertQuotaBucketBindingSubjectReferences(kv, binding) {
  if (binding.subjectType !== 'connectionModelAccess') return;

  const access = findConnectionModelAccessById(kv, binding.subjectId);

  if (!access) {
    throw new Error('registry_model_access_quota_binding_subject_not_found');
  }
}

function assertProviderQuotaScopeReferences(kv, quota) {
  if (quota.scopeRef?.type !== 'connectionModelAccess') return;

  const access = findConnectionModelAccessById(kv, quota.scopeRef.id);

  if (!access) {
    throw new Error('registry_model_access_provider_quota_scope_not_found');
  }

  const connectionKey = registryRecordStorageKey(
    'providerConnection', { id: access.providerConnectionId }
  );
  const modelKey = registryRecordStorageKey(
    'providerModelDefinition', { id: access.providerModelDefinitionId }
  );

  const connectionRaw = kv.get(connectionKey);
  const modelRaw = kv.get(modelKey);

  if (connectionRaw === undefined) {
    throw new Error('registry_model_access_connection_not_found');
  }

  if (modelRaw === undefined) {
    throw new Error('registry_model_access_model_not_found');
  }

  const connection = validateStoredRegistryRecord(
    connectionKey, 'providerConnection', connectionRaw
  );
  const model = validateStoredRegistryRecord(
    modelKey, 'providerModelDefinition', modelRaw
  );

  if (connection.provider !== model.provider ||
      model.provider !== quota.provider) {
    throw new Error('registry_model_access_provider_quota_provider_mismatch');
  }
}

function assertNoConnectionModelAccessDependents(kv, record) {
  if (record.type === 'connectionModelAccess') {
    const bindings = listValidatedRegistryRecords(kv, 'quotaBucketBinding');
    if (bindings.some((binding) =>
      binding.subjectType === 'connectionModelAccess' &&
      binding.subjectId === record.id
    )) {
      throw new Error('registry_model_access_references_quota_binding');
    }

    const quotas = listValidatedRegistryRecords(kv, 'providerQuota');
    if (quotas.some((quota) =>
      quota.scopeRef?.type === 'connectionModelAccess' &&
      quota.scopeRef.id === record.id
    )) {
      throw new Error('registry_model_access_references_provider_quota');
    }

    return;
  }

  if (record.type !== 'providerConnection' &&
      record.type !== 'providerModelDefinition') return;

  const accesses = listValidatedRegistryRecords(kv, 'connectionModelAccess');

  for (const access of accesses) {
    if (record.type === 'providerConnection' &&
        access.providerConnectionId === record.id) {
      throw new Error('registry_model_access_references_connection');
    }

    if (record.type === 'providerModelDefinition' &&
        access.providerModelDefinitionId === record.id) {
      throw new Error('registry_model_access_references_model');
    }
  }
}

function assertConnectionProviderUpdateCompatible(kv, previous, next) {
  if (!previous || previous.provider === next.provider) return;

  const accesses = listValidatedRegistryRecords(kv, 'connectionModelAccess');
  if (accesses.some((access) => access.providerConnectionId === next.id)) {
    throw new Error('registry_model_access_provider_immutable');
  }
}

function updateRegistryRecordIndexes(kv, previousRecord, nextRecord) {
  const changed = new Map();
  const getMutableIndex = (key) => {
    if (!changed.has(key)) {
      const current = kv.get(key);
      if (current !== undefined && (
        !current || current.key !== key || !Array.isArray(current.recordKeys) ||
        !current.recordKeys.every((value) => typeof value === 'string' && value.length > 0)
      )) throw new Error('registry_index_corrupt');
      changed.set(key, new Set(current?.recordKeys || []));
    }
    return changed.get(key);
  };

  if (previousRecord) {
    const recordKey = registryRecordStorageKey(previousRecord.type, previousRecord);
    for (const entry of buildRegistryIndexEntries([previousRecord])) {
      getMutableIndex(entry.key).delete(recordKey);
    }
  }

  if (nextRecord) {
    const recordKey = registryRecordStorageKey(nextRecord.type, nextRecord);
    for (const entry of buildRegistryIndexEntries([nextRecord])) {
      getMutableIndex(entry.key).add(recordKey);
    }
  }

  for (const [key, recordKeys] of [...changed.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (recordKeys.size === 0) kv.delete(key);
    else kv.put(key, { key, recordKeys: [...recordKeys].sort((a, b) => a.localeCompare(b)) });
  }
}

const MODEL_DEFINITION_BATCH_FIELDS = new Set([
  'provider', 'providerModelId', 'displayName', 'discoverySource', 'catalogVersion',
  'contextLength', 'inputModalities', 'outputModalities', 'declaredCapabilities',
  'capabilityEvidenceRefs', 'publicPricingEvidence', 'modelLifecycleStatus',
  'firstDiscoveredAt', 'lastDiscoveredAt', 'lifecycleStatusObserved'
]);

function modelDefinitionNaturalIdentity(provider, providerModelId) {
  return JSON.stringify([provider, providerModelId]);
}

function lifecycleRank(status) {
  return status === 'disabled' ? 2 : status === 'deprecated' ? 1 : 0;
}

function mergeProviderModelDefinition(previous, incoming, id) {
  const {
    lifecycleStatusObserved = false,
    ...canonicalIncoming
  } = incoming;

  if (!previous) {
    return validateVersionedRegistryRecord({
      schemaVersion: 1,
      type: 'providerModelDefinition',
      id,
      ...canonicalIncoming
    });
  }

  const incomingTime = Date.parse(canonicalIncoming.lastDiscoveredAt);
  const previousTime = Date.parse(previous.lastDiscoveredAt);

  // A stale observation must never overwrite newer canonical metadata.
  if (incomingTime <= previousTime) return previous;

  const contextLength = canonicalIncoming.contextLength === null
    ? previous.contextLength
    : canonicalIncoming.contextLength;

  const chooseArray = (field) =>
    canonicalIncoming[field].length > 0 ? canonicalIncoming[field] : previous[field];

  const displayName = canonicalIncoming.displayName === canonicalIncoming.providerModelId &&
      previous.displayName !== previous.providerModelId
    ? previous.displayName
    : canonicalIncoming.displayName;

  // Missing lifecycle metadata is not an instruction to reactivate/deactivate.
  const modelLifecycleStatus = lifecycleStatusObserved === true
    ? canonicalIncoming.modelLifecycleStatus
    : previous.modelLifecycleStatus;

  const merged = {
    schemaVersion: 1,
    type: 'providerModelDefinition',
    id: previous.id,
    provider: previous.provider,
    providerModelId: previous.providerModelId,
    displayName,
    discoverySource: canonicalIncoming.discoverySource,
    catalogVersion: previous.catalogVersion || canonicalIncoming.catalogVersion,
    contextLength,
    inputModalities: chooseArray('inputModalities'),
    outputModalities: chooseArray('outputModalities'),
    declaredCapabilities: chooseArray('declaredCapabilities'),
    capabilityEvidenceRefs: chooseArray('capabilityEvidenceRefs'),
    publicPricingEvidence: chooseArray('publicPricingEvidence'),
    modelLifecycleStatus,
    firstDiscoveredAt: previous.firstDiscoveredAt,
    lastDiscoveredAt: new Date(Math.max(incomingTime, previousTime)).toISOString()
  };

  return validateVersionedRegistryRecord(merged);
}

function rebuildRegistryRecordIndexes(kv, transactionSync) {
  const records = [];
  for (const type of REGISTRY_RECORD_FAMILIES) {
    const prefix = registryRecordStoragePrefix(type);
    const entries = listRegistryStorageEntries(kv, { prefix, limit: MAX_REGISTRY_STORAGE_RECORDS + 1 });
    if (entries.length > MAX_REGISTRY_STORAGE_RECORDS) throw new Error('registry_rebuild_limit_exceeded');
    for (const [key, record] of entries) {
      records.push(validateStoredRegistryRecord(key, type, record));
      if (records.length > MAX_REGISTRY_STORAGE_RECORDS) throw new Error('registry_rebuild_limit_exceeded');
    }
  }

  const rebuilt = buildRegistryIndexEntries(records);
  transactionSync(() => {
    for (const prefix of REGISTRY_INDEX_PREFIXES) {
      const existing = listRegistryStorageEntries(kv, { prefix, limit: MAX_REGISTRY_STORAGE_RECORDS + 1 });
      if (existing.length > MAX_REGISTRY_STORAGE_RECORDS) throw new Error('registry_rebuild_limit_exceeded');
      for (const [key] of existing) kv.delete(key);
    }
    for (const entry of rebuilt) kv.put(entry.key, entry);
  });
  return { recordCount: records.length, indexCount: rebuilt.length };
}

export class AIRegistry {
  constructor(ctx) {
    this.ctx = ctx;
  }

  async fetch(request) {
    const url = new URL(request.url);

    if (
      url.pathname === '/registry/v1/connection-model-access/discovery-upsert-batch' &&
      request.method === 'POST'
    ) {
      const body = await readRegistryInternalBatchBody(request);
      if (
        !body ||
        Object.keys(body).some((key) => !['providerConnectionId', 'provider', 'observedAt', 'models'].includes(key)) ||
        typeof body.providerConnectionId !== 'string' || !PROVIDER_CONNECTION_ID.test(body.providerConnectionId) ||
        typeof body.provider !== 'string' || !Object.hasOwn(PROVIDERS, body.provider) ||
        typeof body.observedAt !== 'string' ||
        !Number.isFinite(Date.parse(body.observedAt)) ||
        new Date(body.observedAt).toISOString() !== body.observedAt ||
        !Array.isArray(body.models) || body.models.length < 1 ||
        body.models.length > MAX_CONNECTION_MODEL_ACCESS_BATCH_SIZE
      ) {
        return jsonResponse(400, { error: 'registry_model_access_batch_invalid' });
      }

      try {
        const incomingModels = [];
        const batchPairs = new Set();

        for (const incoming of body.models) {
          if (
            !incoming || typeof incoming !== 'object' || Array.isArray(incoming) ||
            Object.keys(incoming).some((key) => !['providerModelDefinitionId', 'providerModelId'].includes(key)) ||
            typeof incoming.providerModelDefinitionId !== 'string' ||
            !/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(incoming.providerModelDefinitionId) ||
            typeof incoming.providerModelId !== 'string' || !incoming.providerModelId.trim() ||
            incoming.providerModelId.length > 160 || /[\u0000-\u001f\u007f]/.test(incoming.providerModelId)
          ) {
            throw new Error('registry_model_access_batch_record_invalid');
          }

          const pair = JSON.stringify([body.providerConnectionId, incoming.providerModelDefinitionId]);
          if (batchPairs.has(pair)) throw new Error('registry_model_access_identity_conflict');
          batchPairs.add(pair);
          incomingModels.push(incoming);
        }

        const outcome = this.ctx.storage.transactionSync(() => {
          const kv = this.ctx.storage.kv;
          const connectionKey = registryRecordStorageKey(
            'providerConnection', { id: body.providerConnectionId }
          );
          const connectionRaw = kv.get(connectionKey);
          if (connectionRaw === undefined) throw new Error('registry_model_access_connection_not_found');
          const connection = validateStoredRegistryRecord(
            connectionKey, 'providerConnection', connectionRaw
          );
          if (connection.provider !== body.provider) {
            throw new Error('registry_model_access_provider_mismatch');
          }

          const entries = listRegistryStorageEntries(kv, {
            prefix: registryRecordStoragePrefix('connectionModelAccess'),
            limit: MAX_REGISTRY_STORAGE_RECORDS + 1
          });
          if (entries.length > MAX_REGISTRY_STORAGE_RECORDS) {
            throw new Error('registry_rebuild_limit_exceeded');
          }

          const existingByPair = new Map();
          const existingIds = new Set();
          for (const [key, value] of entries) {
            const access = validateStoredRegistryRecord(
              key, 'connectionModelAccess', value
            );
            const pair = JSON.stringify([
              access.providerConnectionId,
              access.providerModelDefinitionId
            ]);
            if (existingByPair.has(pair) || existingIds.has(access.id)) {
              throw new Error('registry_model_access_identity_conflict');
            }
            existingByPair.set(pair, access);
            existingIds.add(access.id);
          }

          const newAccessCount = incomingModels.reduce((count, incoming) => {
            const pair = JSON.stringify([body.providerConnectionId, incoming.providerModelDefinitionId]);
            return count + (existingByPair.has(pair) ? 0 : 1);
          }, 0);
          if (entries.length + newAccessCount > MAX_REGISTRY_STORAGE_RECORDS) {
            throw new Error('registry_rebuild_limit_exceeded');
          }

          let created = 0;
          let updated = 0;
          let unchanged = 0;

          for (const incoming of incomingModels) {
            const modelKey = registryRecordStorageKey(
              'providerModelDefinition', { id: incoming.providerModelDefinitionId }
            );
            const modelRaw = kv.get(modelKey);
            if (modelRaw === undefined) throw new Error('registry_model_access_model_not_found');
            const model = validateStoredRegistryRecord(
              modelKey, 'providerModelDefinition', modelRaw
            );
            if (model.provider !== body.provider || model.providerModelId !== incoming.providerModelId) {
              throw new Error('registry_model_access_provider_mismatch');
            }

            const pair = JSON.stringify([body.providerConnectionId, model.id]);
            const previous = existingByPair.get(pair);
            if (previous?.lastDiscoveryAt &&
                Date.parse(body.observedAt) <= Date.parse(previous.lastDiscoveryAt)) {
              unchanged += 1;
              continue;
            }

            let accessId = previous?.id || null;
            if (!accessId) {
              for (let attempt = 0; attempt < 5; attempt += 1) {
                const candidateId = crypto.randomUUID();
                if (!existingIds.has(candidateId)) {
                  accessId = candidateId;
                  break;
                }
              }
              if (!accessId) throw new Error('registry_model_access_identity_conflict');
            }

            const record = validateVersionedRegistryRecord({
              schemaVersion: 1,
              type: 'connectionModelAccess',
              id: accessId,
              providerConnectionId: body.providerConnectionId,
              providerModelDefinitionId: model.id,
              availability: 'available',
              accessSource: 'provider_api',
              entitlementStatus: previous?.entitlementStatus ?? 'unknown',
              billingEvidence: previous?.billingEvidence ?? null,
              lastDiscoveryAt: body.observedAt,
              lastTest: previous?.lastTest ?? null,
              lastTestedAt: previous?.lastTestedAt ?? null,
              accessExpiresAt: previous?.accessExpiresAt ?? null
            });

            const key = registryRecordStorageKey('connectionModelAccess', record);
            updateRegistryRecordIndexes(kv, previous, record);
            kv.put(key, record);
            existingByPair.set(pair, record);
            existingIds.add(record.id);
            if (previous) updated += 1;
            else created += 1;
          }

          return { created, updated, unchanged };
        });

        return jsonResponse(200, { saved: true, ...outcome });
      } catch (error) {
        return registryInternalError(error);
      }
    }

    if (
      url.pathname === '/registry/v1/provider-model-definitions/upsert-batch' &&
      request.method === 'POST'
    ) {
      const body = await readRegistryInternalBatchBody(request);

      if (
        !body ||
        Object.keys(body).some((key) => !['provider', 'models'].includes(key)) ||
        typeof body.provider !== 'string' ||
        !Object.hasOwn(PROVIDERS, body.provider) ||
        !Array.isArray(body.models) ||
        body.models.length < 1 ||
        body.models.length > MAX_MODEL_DEFINITION_BATCH_SIZE
      ) {
        return jsonResponse(400, { error: 'registry_model_batch_invalid' });
      }

      try {
        const incomingModels = [];
        const batchIdentities = new Set();

        for (const incoming of body.models) {
          if (
            !incoming ||
            typeof incoming !== 'object' ||
            Array.isArray(incoming) ||
            Object.keys(incoming).some((key) => !MODEL_DEFINITION_BATCH_FIELDS.has(key)) ||
            (Object.hasOwn(incoming, 'lifecycleStatusObserved') && typeof incoming.lifecycleStatusObserved !== 'boolean') ||
            incoming.provider !== body.provider
          ) {
            throw new Error('registry_model_batch_record_invalid');
          }

          const {
            lifecycleStatusObserved = false,
            ...canonicalIncoming
          } = incoming;
          const candidate = validateVersionedRegistryRecord({
            schemaVersion: 1,
            type: 'providerModelDefinition',
            id: 'batch-validation-id',
            ...canonicalIncoming
          });

          const identity = modelDefinitionNaturalIdentity(
            candidate.provider,
            candidate.providerModelId
          );

          if (batchIdentities.has(identity)) {
            throw new Error('registry_model_identity_conflict');
          }

          batchIdentities.add(identity);
          incomingModels.push({ ...canonicalIncoming, lifecycleStatusObserved });
        }

        const outcome = this.ctx.storage.transactionSync(() => {
          const kv = this.ctx.storage.kv;
          const entries = listRegistryStorageEntries(kv, {
            prefix: registryRecordStoragePrefix('providerModelDefinition'),
            limit: MAX_REGISTRY_STORAGE_RECORDS + 1
          });

          if (entries.length > MAX_REGISTRY_STORAGE_RECORDS) {
            throw new Error('registry_rebuild_limit_exceeded');
          }

          // One bounded storage scan and one natural-identity map per batch.
          const existingByIdentity = new Map();

          for (const [key, value] of entries) {
            const existing = validateStoredRegistryRecord(
              key,
              'providerModelDefinition',
              value
            );

            const identity = modelDefinitionNaturalIdentity(
              existing.provider,
              existing.providerModelId
            );

            if (existingByIdentity.has(identity)) {
              throw new Error('registry_model_identity_conflict');
            }

            existingByIdentity.set(identity, existing);
          }

          const newModelCount = incomingModels.reduce((count, incoming) => {
            const identity = modelDefinitionNaturalIdentity(incoming.provider, incoming.providerModelId);
            return count + (existingByIdentity.has(identity) ? 0 : 1);
          }, 0);
          if (entries.length + newModelCount > MAX_REGISTRY_STORAGE_RECORDS) {
            throw new Error('registry_rebuild_limit_exceeded');
          }

          const reservedIds = new Set();
          const saved = [];
          let created = 0;
          let updated = 0;
          let stale = 0;
          let unchanged = 0;

          for (const incoming of incomingModels) {
            const identity = modelDefinitionNaturalIdentity(
              incoming.provider,
              incoming.providerModelId
            );
            const previous = existingByIdentity.get(identity);

            let id = previous?.id || null;

            if (!id) {
              for (let attempt = 0; attempt < 5; attempt += 1) {
                const candidateId = crypto.randomUUID();
                const candidateKey = registryRecordStorageKey(
                  'providerModelDefinition',
                  { id: candidateId }
                );

                if (!reservedIds.has(candidateId) && kv.get(candidateKey) === undefined) {
                  id = candidateId;
                  break;
                }
              }

              if (!id) throw new Error('registry_model_definition_id_collision');
            }

            reservedIds.add(id);

            const record = mergeProviderModelDefinition(previous, incoming, id);

            if (previous && record === previous) {
              stale += 1;
              unchanged += 1;
              saved.push({ id: previous.id, providerModelId: previous.providerModelId, disposition: 'stale' });
              continue;
            }

            const key = registryRecordStorageKey('providerModelDefinition', record);

            // Natural identity is immutable; ID is preserved on every update.
            if (previous && key !== registryRecordStorageKey(
              'providerModelDefinition',
              previous
            )) {
              throw new Error('registry_model_identity_immutable');
            }

            updateRegistryRecordIndexes(kv, previous, record);
            kv.put(key, record);

            existingByIdentity.set(identity, record);

            if (previous) updated += 1;
            else created += 1;

            saved.push({
              id: record.id,
              providerModelId: record.providerModelId,
              disposition: previous ? 'updated' : 'created'
            });
          }

          return { created, updated, stale, unchanged, records: saved };
        });

        return jsonResponse(200, { saved: true, ...outcome });
      } catch (error) {
        return registryInternalError(error);
      }
    }

    if (url.pathname === '/registry/v1/provider-connection/upsert' && request.method === 'POST') {
      const body = await readRegistryInternalBody(request);
      if (!body || Object.keys(body).some((key) => !['record', 'fingerprintCandidates', 'expectedUpdatedAt'].includes(key)) ||
          !Object.hasOwn(body, 'expectedUpdatedAt') ||
          !(body.expectedUpdatedAt === null || (typeof body.expectedUpdatedAt === 'string' && Number.isFinite(Date.parse(body.expectedUpdatedAt))))) {
        return jsonResponse(400, { error: 'invalid_json' });
      }
      try {
        const record = validateVersionedRegistryRecord(body.record);
        if (record.type !== 'providerConnection') throw new Error('registry_record_type_invalid');
        const candidates = validateProviderConnectionFingerprintCandidates(record, body.fingerprintCandidates);
        const key = registryRecordStorageKey('providerConnection', record);
        const kv = this.ctx.storage.kv;
        const outcome = this.ctx.storage.transactionSync(() => {
          const entries = listRegistryStorageEntries(kv, {
            prefix: registryRecordStoragePrefix('providerConnection'),
            limit: MAX_REGISTRY_STORAGE_RECORDS + 1
          });
          if (entries.length > MAX_REGISTRY_STORAGE_RECORDS) throw new Error('registry_rebuild_limit_exceeded');
          const previousRaw = kv.get(key);
          const previous = previousRaw === undefined
            ? null
            : validateStoredRegistryRecord(key, 'providerConnection', previousRaw);
          const expectedMatches = body.expectedUpdatedAt === null
            ? previous === null
            : previous !== null && previous.updatedAt === body.expectedUpdatedAt;
          if (!expectedMatches) return { conflict: true };
          if (previous && previous.provider !== record.provider) {
            return { providerImmutable: true };
          }

          const candidateVersions = new Set(candidates.map((candidate) => candidate.keyVersion));
          for (const [existingKey, existingValue] of entries) {
            const existing = validateStoredRegistryRecord(existingKey, 'providerConnection', existingValue);
            if (existingKey === key || existing.provider !== record.provider) continue;
            if (!candidateVersions.has(existing.credentialFingerprint.keyVersion)) {
              return { keyVersionMissing: true };
            }
            const duplicate = candidates.some((candidate) =>
              candidate.keyVersion === existing.credentialFingerprint.keyVersion &&
              candidate.value === existing.credentialFingerprint.value
            );
            if (duplicate) return { duplicate: true };
          }

          updateRegistryRecordIndexes(kv, previous, record);
          kv.put(key, record);
          return { duplicate: false, disposition: previous ? 'updated' : 'created' };
        });
        if (outcome.keyVersionMissing) return jsonResponse(409, { error: 'registry_connection_fingerprint_key_version_missing' });
        if (outcome.duplicate) return jsonResponse(409, { error: 'registry_connection_fingerprint_conflict' });
        if (outcome.conflict) return jsonResponse(409, { error: 'registry_connection_write_conflict' });
        if (outcome.providerImmutable) return jsonResponse(409, { error: 'provider_connection_provider_immutable' });
        return jsonResponse(200, { saved: true, disposition: outcome.disposition, key });
      } catch (error) {
        return registryInternalError(error);
      }
    }

    if (url.pathname === '/registry/v1/provider-principal/upsert' && request.method === 'POST') {
      const body = await readRegistryInternalBody(request);
      if (!body || Object.keys(body).some((key) => !['record', 'fingerprintCandidates'].includes(key)) ||
          !Object.hasOwn(body, 'record') || !Object.hasOwn(body, 'fingerprintCandidates')) {
        return jsonResponse(400, { error: 'invalid_json' });
      }
      try {
        const record = validateVersionedRegistryRecord(body.record);
        if (record.type !== 'providerPrincipal') throw new Error('registry_record_type_invalid');
        const candidates = validateProviderPrincipalFingerprintCandidates(record, body.fingerprintCandidates);
        const key = registryRecordStorageKey('providerPrincipal', record);
        const kv = this.ctx.storage.kv;
        const outcome = this.ctx.storage.transactionSync(() => {
          const entries = listRegistryStorageEntries(kv, {
            prefix: registryRecordStoragePrefix('providerPrincipal'),
            limit: MAX_REGISTRY_STORAGE_RECORDS + 1
          });
          if (entries.length > MAX_REGISTRY_STORAGE_RECORDS) throw new Error('registry_rebuild_limit_exceeded');
          const previousAtKey = kv.get(key);
          if (previousAtKey !== undefined) validateStoredRegistryRecord(key, 'providerPrincipal', previousAtKey);
          const candidateVersions = new Set(candidates.map((candidate) => candidate.keyVersion));
          for (const [existingKey, existingValue] of entries) {
            const existing = validateStoredRegistryRecord(existingKey, 'providerPrincipal', existingValue);
            if (existing.provider !== record.provider || existing.scopeType !== record.scopeType) continue;
            if (!candidateVersions.has(existing.scopeFingerprint.keyVersion)) return { keyVersionMissing: true };
            const duplicate = candidates.some((candidate) =>
              candidate.keyVersion === existing.scopeFingerprint.keyVersion && candidate.value === existing.scopeFingerprint.value
            );
            if (duplicate) return { duplicate: existing };
          }
          if (previousAtKey !== undefined) return { conflict: true };
          updateRegistryRecordIndexes(kv, null, record);
          kv.put(key, record);
          return { created: record };
        });
        if (outcome.keyVersionMissing) return jsonResponse(409, { error: 'registry_principal_fingerprint_key_version_missing' });
        if (outcome.conflict) return jsonResponse(409, { error: 'registry_principal_write_conflict' });
        if (outcome.duplicate) return jsonResponse(200, { saved: true, disposition: 'unchanged', record: outcome.duplicate });
        return jsonResponse(200, { saved: true, disposition: 'created', record: outcome.created });
      } catch (error) {
        return registryInternalError(error);
      }
    }

    if (url.pathname === '/registry/v1/provider-connection/principal-link' && request.method === 'POST') {
      const body = await readRegistryInternalBody(request);
      if (!body || Object.keys(body).some((key) => !['connectionId', 'principalId', 'operation', 'expectedUpdatedAt', 'proposedUpdatedAt'].includes(key)) ||
          typeof body.connectionId !== 'string' || typeof body.principalId !== 'string' ||
          !['link', 'unlink'].includes(body.operation) ||
          typeof body.expectedUpdatedAt !== 'string' || !Number.isFinite(Date.parse(body.expectedUpdatedAt)) ||
          typeof body.proposedUpdatedAt !== 'string' || !Number.isFinite(Date.parse(body.proposedUpdatedAt))) {
        return jsonResponse(400, { error: 'invalid_json' });
      }
      try {
        const connectionKey = registryRecordStorageKey('providerConnection', { id: body.connectionId });
        const principalKey = registryRecordStorageKey('providerPrincipal', { id: body.principalId });
        const kv = this.ctx.storage.kv;
        const outcome = this.ctx.storage.transactionSync(() => {
          const current = kv.get(connectionKey);
          const principal = kv.get(principalKey);
          if (current === undefined) return { missingConnection: true };
          if (principal === undefined) return { missingPrincipal: true };
          validateStoredRegistryRecord(connectionKey, 'providerConnection', current);
          validateStoredRegistryRecord(principalKey, 'providerPrincipal', principal);
          if (current.updatedAt !== body.expectedUpdatedAt) return { conflict: true };
          if (current.provider !== principal.provider) return { providerMismatch: true };
          if (body.operation === 'link' && (principal.confidence !== 'high' || !principal.verifiedAt)) return { notVerified: true };
          const refs = new Set(current.providerPrincipalRefs);
          const hadRef = refs.has(principal.id);
          if (body.operation === 'link') refs.add(principal.id);
          else refs.delete(principal.id);
          const changed = hadRef !== refs.has(principal.id);
          if (!changed) return { unchanged: true, record: current };
          const proposedMs = Date.parse(body.proposedUpdatedAt);
          if (proposedMs <= Date.parse(current.updatedAt) || proposedMs < Date.parse(principal.verifiedAt)) return { timestampInvalid: true };
          const next = validateVersionedRegistryRecord({
            ...current,
            providerPrincipalRefs: [...refs].sort((a, b) => a.localeCompare(b)),
            updatedAt: body.proposedUpdatedAt
          });
          updateRegistryRecordIndexes(kv, current, next);
          kv.put(connectionKey, next);
          return { changed: true, record: next };
        });
        if (outcome.missingConnection) return jsonResponse(404, { error: 'provider_connection_not_found' });
        if (outcome.missingPrincipal) return jsonResponse(404, { error: 'provider_principal_not_found' });
        if (outcome.conflict) return jsonResponse(409, { error: 'provider_connection_write_conflict' });
        if (outcome.providerMismatch) return jsonResponse(409, { error: 'provider_principal_provider_mismatch' });
        if (outcome.notVerified) return jsonResponse(409, { error: 'provider_principal_not_verified' });
        if (outcome.timestampInvalid) return jsonResponse(409, { error: 'provider_principal_link_timestamp_invalid' });
        return jsonResponse(200, { saved: true, disposition: outcome.unchanged ? 'unchanged' : body.operation === 'link' ? 'linked' : 'unlinked', record: outcome.record });
      } catch (error) {
        return registryInternalError(error);
      }
    }

    if (url.pathname === '/registry/v1/record/get' && request.method === 'POST') {
      const body = await readRegistryInternalBody(request);
      if (!body) return jsonResponse(400, { error: 'invalid_json' });
      try {
        const key = registryRecordStorageKey(body.type, body.identity);
        const record = this.ctx.storage.kv.get(key);
        if (record === undefined) return jsonResponse(200, { found: false, key });
        validateStoredRegistryRecord(key, body.type, record);
        return jsonResponse(200, { found: true, key, record });
      } catch (error) {
        return registryInternalError(error);
      }
    }

    if (url.pathname === '/registry/v1/record/put' && request.method === 'POST') {
      const body = await readRegistryInternalBody(request);
      if (!body) return jsonResponse(400, { error: 'invalid_json' });
      try {
        const record = validateVersionedRegistryRecord(body.record);
        const key = registryRecordStorageKey(record.type, record);
        const disposition = this.ctx.storage.transactionSync(() => {
          const kv = this.ctx.storage.kv;
          const previous = kv.get(key);

          if (previous !== undefined) {
            validateStoredRegistryRecord(key, record.type, previous);
          }

          if (record.type === 'providerModelDefinition') {
            if (previous &&
                (previous.provider !== record.provider ||
                 previous.providerModelId !== record.providerModelId)) {
              throw new Error('registry_model_identity_immutable');
            }
            assertUniqueProviderModelIdentity(kv, record, key);
          }

          if (record.type === 'connectionModelAccess') {
            if (previous && previous.id !== record.id) {
              throw new Error('registry_model_access_identity_immutable');
            }
            assertUniqueConnectionModelAccessId(kv, record, key);
            assertConnectionModelAccessReferences(kv, record);
          }

          if (record.type === 'quotaBucketBinding') {
            assertQuotaBucketBindingSubjectReferences(kv, record);
          }

          if (record.type === 'providerQuota') {
            assertProviderQuotaScopeReferences(kv, record);
          }

          if (record.type === 'providerConnection') {
            assertConnectionProviderUpdateCompatible(kv, previous, record);
          }

          updateRegistryRecordIndexes(kv, previous, record);
          kv.put(key, record);
          return previous === undefined ? 'created' : 'updated';
        });

        return jsonResponse(200, { saved: true, disposition, key });
      } catch (error) {
        return registryInternalError(error);
      }
    }

    if (url.pathname === '/registry/v1/record/delete' && request.method === 'POST') {
      const body = await readRegistryInternalBody(request);
      if (!body) return jsonResponse(400, { error: 'invalid_json' });
      try {
        const key = registryRecordStorageKey(body.type, body.identity);
        const deleted = this.ctx.storage.transactionSync(() => {
          const kv = this.ctx.storage.kv;
          const previous = kv.get(key);
          if (previous === undefined) return false;
          validateStoredRegistryRecord(key, body.type, previous);

          assertNoConnectionModelAccessDependents(kv, previous);

          updateRegistryRecordIndexes(kv, previous, null);
          kv.delete(key);
          return true;
        });
        return jsonResponse(200, { deleted, key });
      } catch (error) {
        return registryInternalError(error);
      }
    }

    if (url.pathname === '/registry/v1/records/list' && request.method === 'POST') {
      const body = await readRegistryInternalBody(request);
      if (!body) return jsonResponse(400, { error: 'invalid_json' });
      try {
        const prefix = registryRecordStoragePrefix(body.type);
        const limit = body.limit === undefined ? 100 : body.limit;
        if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_REGISTRY_PAGE_SIZE) {
          throw new Error('registry_page_limit_invalid');
        }
        const options = { prefix, limit: limit + 1 };
        if (body.cursor !== undefined && body.cursor !== null) {
          if (typeof body.cursor !== 'string' || !body.cursor.startsWith(prefix) || body.cursor.length > 400) {
            throw new Error('registry_cursor_invalid');
          }
          options.startAfter = body.cursor;
        }
        const entries = listRegistryStorageEntries(this.ctx.storage.kv, options);
        const hasMore = entries.length > limit;
        const page = entries.slice(0, limit);
        const records = page.map(([key, record]) => validateStoredRegistryRecord(key, body.type, record));
        return jsonResponse(200, {
          records,
          nextCursor: hasMore && page.length ? page[page.length - 1][0] : null
        });
      } catch (error) {
        return registryInternalError(error);
      }
    }

    if (url.pathname === '/registry/v1/indexes/rebuild' && request.method === 'POST') {
      const body = await readRegistryInternalBody(request);
      if (!body || Object.keys(body).length !== 0) return jsonResponse(400, { error: 'invalid_request' });
      try {
        const result = rebuildRegistryRecordIndexes(
          this.ctx.storage.kv,
          (callback) => this.ctx.storage.transactionSync(callback)
        );
        return jsonResponse(200, { rebuilt: true, ...result });
      } catch (error) {
        return registryInternalError(error);
      }
    }

    if (url.pathname === '/registry/read' && request.method === 'GET') {
      const registry = this.ctx.storage.kv.get('registry');
      return jsonResponse(200, registry || DEFAULT_REGISTRY());
    }

    if (url.pathname === '/registry/write' && request.method === 'POST') {
      let incoming;
      try { incoming = await request.json(); } catch { return jsonResponse(400, { error: 'invalid_json' }); }
      if (!incoming || !Array.isArray(incoming.models) || incoming.models.length > 20 || !Number.isSafeInteger(incoming.revision)) {
        return jsonResponse(400, { error: 'registry_invalid' });
      }
      const outcome = this.ctx.storage.transactionSync(() => {
        const current = this.ctx.storage.kv.get('registry') || DEFAULT_REGISTRY();
        if (incoming.revision !== current.revision) return { conflict: true, registry: current };
        const next = {
          version: 2,
          revision: current.revision + 1,
          updatedAt: new Date().toISOString(),
          defaultModelId: typeof incoming.defaultModelId === 'string' ? incoming.defaultModelId : null,
          allowPaidModels: incoming.allowPaidModels === true,
          allowPaidFallbacks: incoming.allowPaidFallbacks === true,
          allowPremiumModels: incoming.allowPremiumModels === true,
          models: incoming.models
        };
        this.ctx.storage.kv.put('registry', next);
        return { conflict: false, registry: next };
      });
      if (outcome.conflict) return jsonResponse(409, { error: 'registry_write_conflict', revision: outcome.registry.revision });
      return jsonResponse(200, { registry: outcome.registry });
    }

    if (url.pathname === '/consent/record' && request.method === 'POST') {
      let body;
      try { body = await request.json(); } catch { return jsonResponse(400, { error: 'invalid_json' }); }
      const userId = String(body?.userId || '');
      if (!/^\d{1,20}$/.test(userId)) return jsonResponse(400, { error: 'consent_user_invalid' });
      if (body?.policyVersion !== CHAT_PRIVACY_POLICY_VERSION) return jsonResponse(400, { error: 'chat_consent_version_required' });
      const acceptedAt = new Date().toISOString();
      this.ctx.storage.transactionSync(() => {
        this.ctx.storage.kv.put(`chatConsent:${userId}`, {
          policyVersion: CHAT_PRIVACY_POLICY_VERSION,
          acceptedAt
        });
      });
      return jsonResponse(200, { saved: true, policyVersion: CHAT_PRIVACY_POLICY_VERSION, acceptedAt });
    }

    if (url.pathname === '/consent/revoke' && request.method === 'POST') {
      let body;
      try { body = await request.json(); } catch { return jsonResponse(400, { error: 'invalid_json' }); }
      const userId = String(body?.userId || '');
      if (!/^\d{1,20}$/.test(userId)) return jsonResponse(400, { error: 'consent_user_invalid' });
      this.ctx.storage.transactionSync(() => {
        this.ctx.storage.kv.delete(`chatConsent:${userId}`);
      });
      return jsonResponse(200, { revoked: true });
    }

    if (url.pathname === '/quota' && request.method === 'POST') {
      let body;
      try { body = await request.json(); } catch { return jsonResponse(400, { error: 'invalid_json' }); }
      const type = body?.type;
      const userId = String(body?.userId || '');
      if (type !== 'chat' && type !== 'provider') return jsonResponse(400, { error: 'quota_request_invalid' });
      if (type === 'chat' && !/^\d{1,20}$/.test(userId)) return jsonResponse(400, { error: 'quota_user_invalid' });
      const day = new Date().toISOString().slice(0, 10);
      const minute = Math.floor(Date.now() / 60_000);
      const outcome = this.ctx.storage.transactionSync(() => {
        let usage = this.ctx.storage.kv.get('chatUsage');
        if (!usage || usage.day !== day) usage = { day, providerDaily: 0, providerMinute: 0, minute, users: {} };
        if (usage.minute !== minute) { usage.minute = minute; usage.providerMinute = 0; }
        if (type === 'chat') {
          const count = Number(usage.users[userId] || 0);
          if (count >= CHAT_USER_DAILY_LIMIT) return { allowed: false, code: 'chat_user_daily_limit_reached' };
        }
        if (usage.providerDaily >= CHAT_GATEWAY_DAILY_LIMIT) return { allowed: false, code: 'chat_gateway_daily_limit_reached' };
        if (usage.providerMinute >= CHAT_GATEWAY_PER_MINUTE_LIMIT) return { allowed: false, code: 'chat_gateway_rate_limited' };
        usage.providerDaily += 1;
        usage.providerMinute += 1;
        if (type === 'chat') usage.users[userId] = Number(usage.users[userId] || 0) + 1;
        this.ctx.storage.kv.put('chatUsage', usage);
        return { allowed: true, remainingDaily: type === 'provider' ? CHAT_GATEWAY_DAILY_LIMIT - usage.providerDaily : CHAT_USER_DAILY_LIMIT - usage.users[userId] };
      });
      return jsonResponse(200, outcome);
    }

    return jsonResponse(404, { error: 'not_found' });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = corsFor(request, env);

    if (request.method === 'OPTIONS') {
      if (!cors) return jsonResponse(403, { error: 'origin_not_allowed' });
      return new Response(null, { status: 204, headers: cors });
    }

    if (url.pathname === '/health' && request.method === 'GET') {
      if (request.headers.has('Origin') && !cors) return jsonResponse(403, { error: 'origin_not_allowed' });
      const configured = Boolean(env.TELEGRAM_BOT_ID && env.OWNER_TELEGRAM_IDS && env.VAULT_ENCRYPTION_KEY && env.AI_REGISTRY);
      let registryStatus = configured ? 'unavailable' : 'not_configured';
      let chatReady = false;
      if (configured) {
        try {
          const registry = await loadRegistry(env);
          registryStatus = 'ok';
          chatReady = selectChatCandidates(registry).length > 0;
        } catch {
          registryStatus = 'unavailable';
        }
      }
      return jsonResponse(200, {
        status: configured && registryStatus === 'ok' ? 'ok' : 'setup_required',
        service: 'rxora-ai-gateway',
        registryStatus,
        capabilities: ['owner-model-registry', 'provider-connectivity-tests', 'free-model-routing', 'automatic-free-fallback'],
        userChatEnabled: configured && registryStatus === 'ok' && chatReady,
        chatAvailability: !configured ? 'setup_required' : registryStatus !== 'ok' ? 'registry_unavailable' : chatReady ? 'ready' : 'no_tested_active_model'
      }, cors || {});
    }

    if (!cors) return jsonResponse(403, { error: 'origin_not_allowed' });
    if (request.method !== 'POST') return jsonResponse(405, { error: 'method_not_allowed' }, cors);

    try {
      if (url.pathname === '/chat') return await handleChatRoute(request, env, cors);
      if (url.pathname === '/chat/consent/revoke') return await handleChatConsentRevoke(request, env, cors);
      return await handleOwnerRoute(url.pathname, request, env).then(async (response) => {
        const headers = new Headers(response.headers);
        for (const [key, value] of Object.entries(cors)) headers.set(key, value);
        return new Response(response.body, { status: response.status, headers });
      });
    } catch (error) {
      const message = String(error?.message || 'gateway_request_failed');
      const authErrors = new Set([
        'telegram_init_data_missing_or_invalid', 'telegram_init_data_invalid', 'telegram_init_data_duplicate_fields',
        'telegram_hash_missing', 'telegram_signature_missing', 'telegram_signature_invalid',
        'telegram_signature_validation_unavailable', 'telegram_auth_date_invalid', 'telegram_auth_date_in_future',
        'telegram_init_data_expired', 'telegram_user_invalid'
      ]);
      const status = message === 'owner_access_denied' || message === 'origin_not_allowed' ? 403
        : authErrors.has(message) ? 401
          : message === 'all_providers_rate_limited' ? 429
          : message === 'model_not_found' || message === 'provider_connection_not_found' || message === 'provider_principal_not_found' ? 404
          : ['provider_connection_provider_immutable', 'provider_principal_provider_mismatch', 'provider_principal_not_verified', 'provider_principal_link_timestamp_invalid', 'provider_connection_write_conflict', 'registry_connection_fingerprint_conflict', 'registry_connection_fingerprint_key_version_missing', 'registry_connection_write_conflict', 'registry_principal_fingerprint_key_version_missing', 'registry_principal_write_conflict', 'registry_index_corrupt', 'registry_record_key_mismatch', 'registry_write_conflict'].includes(message) ? 409
          : ['provider_fingerprint_keyring_not_configured', 'provider_fingerprint_keyring_invalid', 'provider_fingerprint_crypto_unavailable', 'provider_connection_storage_unavailable', 'vault_encryption_key_not_configured', 'registry_storage_list_unavailable'].includes(message) ? 503
          : message === 'registry_rebuild_limit_exceeded' ? 413
          : message === 'provider_not_supported' || message === 'provider_account_context_not_supported' ? 400
            : message === 'content_type_must_be_json' ? 415
              : message.includes('limit_reached') || message.includes('rate_limited') ? 429
                : message === 'cloudflare_account_id_not_configured' || message === 'free_model_unavailable' || message === 'ai_providers_unavailable' || message.startsWith('provider_http_') ? 503
                  : message === 'patient_specific_dosing_not_supported' ? 422
                    : message === 'registry_write_conflict' ? 409
                      : message === 'model_limit_reached' || message === 'model_not_default' || message.includes('requires_successful_test') || message === 'paid_models_disabled' ? 409
                        : message.endsWith('_invalid') || message.endsWith('_required') || message.endsWith('_missing') ? 400
                          : 500;
      const safeCodes = new Set([
        'gateway_auth_not_configured', 'owner_access_denied', 'telegram_init_data_missing_or_invalid',
        'provider_connection_input_invalid', 'provider_account_context_not_supported', 'provider_account_id_invalid', 'provider_account_id_required', 'provider_model_definition_page_limit_invalid', 'provider_model_definition_cursor_invalid', 'provider_connection_id_invalid', 'provider_connection_page_limit_invalid',
        'provider_connection_cursor_invalid', 'provider_connection_not_found', 'provider_connection_provider_immutable',
        'provider_connection_storage_unavailable', 'provider_account_context_missing', 'provider_principal_page_limit_invalid', 'provider_principal_cursor_invalid',
        'provider_principal_input_invalid', 'provider_principal_id_invalid', 'provider_principal_scope_invalid', 'provider_principal_identifier_invalid',
        'provider_principal_verification_ack_required', 'provider_principal_not_found', 'provider_principal_provider_mismatch',
        'provider_principal_not_verified', 'provider_principal_link_timestamp_invalid', 'provider_connection_write_conflict',
        'registry_principal_fingerprint_candidates_invalid', 'registry_principal_fingerprint_key_version_missing',
        'registry_principal_write_conflict', 'provider_fingerprint_keyring_not_configured',
        'provider_fingerprint_keyring_invalid', 'provider_fingerprint_vault_key_invalid', 'provider_fingerprint_key_invalid',
        'provider_fingerprint_key_separation_invalid', 'provider_fingerprint_key_versions_not_unique',
        'provider_fingerprint_crypto_unavailable', 'provider_fingerprint_input_invalid',
        'registry_connection_fingerprint_conflict', 'registry_connection_fingerprint_key_version_missing', 'registry_connection_fingerprint_candidates_invalid',
        'registry_connection_write_conflict', 'registry_index_corrupt', 'registry_record_key_mismatch', 'registry_rebuild_limit_exceeded',
        'registry_storage_list_unavailable',
        'telegram_init_data_invalid', 'telegram_init_data_duplicate_fields', 'telegram_hash_missing',
        'telegram_signature_missing', 'telegram_signature_invalid', 'telegram_signature_validation_unavailable',
        'telegram_bot_id_not_configured', 'telegram_auth_date_invalid', 'telegram_auth_date_in_future',
        'telegram_init_data_expired', 'telegram_user_invalid', 'owner_ids_not_configured', 'owner_ids_invalid',
        'content_type_must_be_json', 'request_body_too_large', 'request_json_invalid', 'model_input_invalid',
        'provider_not_supported', 'model_label_invalid', 'model_id_invalid', 'api_key_invalid', 'api_key_required',
        'model_not_found', 'model_not_default', 'model_limit_reached', 'vault_encryption_key_not_configured',
        'vault_key_invalid', 'vault_key_must_be_32_bytes_base64', 'encrypted_key_format_invalid',
        'encrypted_key_iv_invalid', 'vault_decryption_failed', 'model_requires_successful_test_within_24h',
        'paid_models_disabled', 'paid_policy_invalid', 'crypto_unavailable', 'provider_response_too_large',
        'provider_invalid_json', 'provider_empty_response', 'provider_unexpected_response', 'provider_timeout',
        'provider_network_error', 'provider_output_limit_reached', 'all_providers_rate_limited', 'paid_fallback_policy_invalid', 'premium_access_policy_invalid', 'billing_tier_invalid', 'access_tier_invalid', 'model_tier_update_invalid', 'cloudflare_account_id_not_configured', 'registry_storage_not_configured', 'registry_read_failed', 'registry_write_failed',
        'registry_write_conflict', 'registry_data_corrupt', 'chat_input_invalid', 'chat_history_invalid',
        'chat_message_invalid', 'chat_last_message_must_be_user', 'chat_consent_required', 'chat_consent_version_required', 'chat_consent_storage_unavailable', 'consent_user_invalid', 'patient_specific_dosing_not_supported',
        'free_model_unavailable', 'free_provider_rate_limited', 'chat_user_daily_limit_reached', 'chat_gateway_daily_limit_reached',
        'chat_gateway_rate_limited', 'quota_service_unavailable', 'ai_providers_unavailable'
      ]);
      const code = safeCodes.has(message) ? message : 'gateway_request_failed';
      return jsonResponse(status, { error: code }, cors);
    }
  }
};
