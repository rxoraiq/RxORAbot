export const MAX_MODELS = 20;
export const MAX_INIT_DATA_AGE_SECONDS = 6 * 60 * 60;

// Fixed HTTPS provider endpoints prevent the gateway from becoming an arbitrary URL proxy.
export const PROVIDERS = Object.freeze({
  openai: Object.freeze({ label: 'OpenAI', baseUrl: 'https://api.openai.com/v1' }),
  groq: Object.freeze({ label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1' }),
  deepseek: Object.freeze({ label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1' }),
  openrouter: Object.freeze({ label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1' }),
  together: Object.freeze({ label: 'Together AI', baseUrl: 'https://api.together.xyz/v1' }),
  mistral: Object.freeze({ label: 'Mistral AI', baseUrl: 'https://api.mistral.ai/v1' }),
  zai: Object.freeze({ label: 'Z.AI', baseUrl: 'https://api.z.ai/api/paas/v4' }),
  cloudflare: Object.freeze({ label: 'Cloudflare Workers AI', baseUrl: 'https://api.cloudflare.com/client/v4/accounts' })
});

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function hexToBytes(value) {
  assert(typeof value === 'string' && /^[a-f0-9]{64}$/i.test(value), 'telegram_public_key_invalid');
  const out = new Uint8Array(32);
  for (let i = 0; i < out.length; i += 1) out[i] = Number.parseInt(value.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function bytesToBase64(bytes) {
  let binary = '';
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value) {
  assert(typeof value === 'string' && value.length > 0, 'vault_key_invalid');
  let binary;
  try { binary = atob(value); } catch { throw new Error('vault_key_invalid'); }
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function base64UrlToBytes(value) {
  assert(typeof value === 'string' && /^[A-Za-z0-9_-]+$/.test(value), 'telegram_signature_invalid');
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4);
  let binary;
  try { binary = atob(padded); } catch { throw new Error('telegram_signature_invalid'); }
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export const TELEGRAM_PRODUCTION_ED25519_PUBLIC_KEY = 'e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d';

/** Validate Telegram's raw initData with Telegram's third-party Ed25519 signature. */
export async function validateTelegramInitData(
  rawInitData,
  botId,
  { nowSeconds = Math.floor(Date.now() / 1000), maxAgeSeconds = MAX_INIT_DATA_AGE_SECONDS, cryptoProvider = globalThis.crypto, publicKeyHex = TELEGRAM_PRODUCTION_ED25519_PUBLIC_KEY } = {}
) {
  assert(typeof rawInitData === 'string' && rawInitData.length > 0 && rawInitData.length <= 8192, 'telegram_init_data_missing_or_invalid');
  assert(typeof botId === 'string' && /^\d{5,20}$/.test(botId), 'telegram_bot_id_not_configured');
  assert(cryptoProvider?.subtle, 'crypto_unavailable');

  const params = new URLSearchParams(rawInitData);
  const entries = Array.from(params.entries());
  assert(entries.length >= 4 && entries.length <= 30, 'telegram_init_data_invalid');
  const unique = new Set(entries.map(([key]) => key));
  assert(unique.size === entries.length, 'telegram_init_data_duplicate_fields');

  const receivedHash = params.get('hash');
  assert(typeof receivedHash === 'string' && /^[a-f0-9]{64}$/i.test(receivedHash), 'telegram_hash_missing');
  const signature = params.get('signature');
  assert(typeof signature === 'string' && signature.length >= 80 && signature.length <= 100, 'telegram_signature_missing');
  const authDate = Number(params.get('auth_date'));
  assert(Number.isSafeInteger(authDate) && authDate > 0, 'telegram_auth_date_invalid');
  assert(authDate <= nowSeconds + 30, 'telegram_auth_date_in_future');
  assert(nowSeconds - authDate <= maxAgeSeconds, 'telegram_init_data_expired');

  const dataCheckString = `${botId}:WebAppData\n` + entries
    .filter(([key]) => key !== 'hash' && key !== 'signature')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');

  const signatureBytes = base64UrlToBytes(signature);
  assert(signatureBytes.byteLength === 64, 'telegram_signature_invalid');
  let publicKey;
  try {
    publicKey = await cryptoProvider.subtle.importKey(
      'raw', hexToBytes(publicKeyHex), { name: 'Ed25519' }, false, ['verify']
    );
  } catch {
    throw new Error('telegram_signature_validation_unavailable');
  }
  let verified = false;
  try {
    verified = await cryptoProvider.subtle.verify(
      { name: 'Ed25519' }, publicKey, signatureBytes, encoder.encode(dataCheckString)
    );
  } catch {
    throw new Error('telegram_signature_validation_unavailable');
  }
  assert(verified, 'telegram_signature_invalid');

  let user;
  try { user = JSON.parse(params.get('user') || 'null'); } catch { throw new Error('telegram_user_invalid'); }
  assert(user && Number.isSafeInteger(user.id) && user.id > 0, 'telegram_user_invalid');
  return { userId: user.id, authDate };
}

export function parseOwnerIds(value) {
  assert(typeof value === 'string' && value.trim().length > 0, 'owner_ids_not_configured');
  const ids = value.split(',').map((part) => part.trim()).filter(Boolean);
  assert(ids.length > 0 && ids.every((id) => /^\d{1,20}$/.test(id)), 'owner_ids_invalid');
  const parsed = ids.map((id) => Number(id));
  assert(parsed.every((id) => Number.isSafeInteger(id) && id > 0), 'owner_ids_invalid');
  return new Set(parsed);
}

export function validateModelInput(input, { requireApiKey = true } = {}) {
  assert(input && typeof input === 'object' && !Array.isArray(input), 'model_input_invalid');
  const provider = String(input.provider || '').trim();
  assert(Object.hasOwn(PROVIDERS, provider), 'provider_not_supported');
  const label = String(input.label || '').trim();
  assert(label.length >= 1 && label.length <= 60, 'model_label_invalid');
  const modelId = String(input.modelId || '').trim();
  const validModelId = provider === 'cloudflare'
    ? /^@cf\/[A-Za-z0-9._:/-]{1,115}$/.test(modelId)
    : /^[A-Za-z0-9._:/-]{1,120}$/.test(modelId);
  assert(modelId.length >= 1 && modelId.length <= 120 && validModelId, 'model_id_invalid');
  const apiKey = typeof input.apiKey === 'string' ? input.apiKey.trim() : '';
  if (requireApiKey) assert(apiKey.length >= 8 && apiKey.length <= 1024 && !/[\r\n]/.test(apiKey), 'api_key_invalid');
  else if (apiKey) assert(apiKey.length >= 8 && apiKey.length <= 1024 && !/[\r\n]/.test(apiKey), 'api_key_invalid');
  const billingTier = String(input.billingTier || (isFreeModel(provider, modelId) ? 'free' : 'paid'));
  assert(billingTier === 'free' || billingTier === 'paid', 'billing_tier_invalid');
  const accessTier = String(input.accessTier || 'premium');
  assert(accessTier === 'free' || accessTier === 'premium', 'access_tier_invalid');
  return { provider, label, modelId, billingTier, accessTier, apiKey };
}

/** Strict, deterministic free classification: only OpenRouter's free router and :free variants. */
export function isFreeModel(provider, modelId) {
  if (provider !== 'openrouter' || typeof modelId !== 'string') return false;
  return modelId === 'openrouter/free' || /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+:free$/.test(modelId);
}

export function getModelCostTier(model) {
  if (model?.billingTier === 'free') return 'free';
  if (model?.billingTier === 'paid') return 'paid';
  return isFreeModel(model?.provider, model?.modelId) ? 'free' : 'paid';
}

export function isModelAllowedByPolicy(model, registry) {
  return getModelCostTier(model) === 'free' || registry?.allowPaidModels === true;
}

async function importAesKey(base64Key, cryptoProvider) {
  const raw = base64ToBytes(base64Key);
  assert(raw.byteLength === 32, 'vault_key_must_be_32_bytes_base64');
  return cryptoProvider.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function encryptApiKey(apiKey, base64VaultKey, cryptoProvider = globalThis.crypto) {
  assert(typeof apiKey === 'string' && apiKey.length > 0, 'api_key_invalid');
  const key = await importAesKey(base64VaultKey, cryptoProvider);
  const iv = cryptoProvider.getRandomValues(new Uint8Array(12));
  const ciphertext = await cryptoProvider.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(apiKey));
  return { algorithm: 'AES-256-GCM', iv: bytesToBase64(iv), ciphertext: bytesToBase64(ciphertext) };
}

export async function decryptApiKey(encrypted, base64VaultKey, cryptoProvider = globalThis.crypto) {
  assert(encrypted?.algorithm === 'AES-256-GCM', 'encrypted_key_format_invalid');
  const key = await importAesKey(base64VaultKey, cryptoProvider);
  const iv = base64ToBytes(encrypted.iv);
  const ciphertext = base64ToBytes(encrypted.ciphertext);
  assert(iv.byteLength === 12, 'encrypted_key_iv_invalid');
  const plaintext = await cryptoProvider.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
  return decoder.decode(plaintext);
}

export function isModelReadyForActivation(model, nowMs = Date.now()) {
  if (!model || model.lastTest?.ok !== true || model.encryptedKey?.algorithm !== 'AES-256-GCM') return false;
  const checkedAt = Date.parse(model.lastTest.checkedAt || '');
  return Number.isFinite(checkedAt) && nowMs >= checkedAt && nowMs - checkedAt <= 24 * 60 * 60 * 1000;
}

export function toPublicModel(model, defaultModelId = null, registry = {}) {
  const provider = PROVIDERS[model.provider];
  if (!provider) return null;
  const costTier = getModelCostTier(model);
  return {
    id: model.id,
    provider: model.provider,
    providerLabel: provider.label,
    label: model.label,
    modelId: model.modelId,
    costTier,
    billingTier: costTier,
    accessTier: model.accessTier === 'premium' ? 'premium' : 'free',
    allowedByPolicy: costTier === 'free' || registry.allowPaidModels === true,
    active: model.active === true,
    isDefault: model.id === defaultModelId,
    keyConfigured: model.encryptedKey?.algorithm === 'AES-256-GCM',
    cooldownUntil: model.cooldownUntil || null,
    lastTest: model.lastTest ? {
      ok: model.lastTest.ok === true,
      latencyMs: Number.isFinite(model.lastTest.latencyMs) ? model.lastTest.latencyMs : null,
      checkedAt: model.lastTest.checkedAt || null,
      errorCode: model.lastTest.errorCode || null
    } : null
  };
}
