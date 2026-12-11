import { validateVersionedRegistryRecord } from './registry-foundation.js';

const encoder = new TextEncoder();
const KEY_VERSION = /^[A-Za-z0-9._-]{1,40}$/;
const PROVIDER = /^[a-z][a-z0-9-]{0,39}$/;
const PRINCIPAL_SCOPES = new Set(['account', 'organization', 'project', 'workspace', 'provider_specific']);
const MAX_KEY_VERSIONS = 8;
const PARSED_KEYRINGS = new WeakSet();

function decodeBase64(value, code) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 256 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new Error(code);
  }
  let binary;
  try { binary = atob(value); } catch { throw new Error(code); }
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function bytesEqual(left, right) {
  if (!(left instanceof Uint8Array) || !(right instanceof Uint8Array) || left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i += 1) difference |= left[i] ^ right[i];
  return difference === 0;
}

function assertProvider(provider) {
  if (typeof provider !== 'string' || !PROVIDER.test(provider)) throw new Error('provider_fingerprint_provider_invalid');
  return provider;
}

function assertFingerprintValue(value) {
  if (!value || typeof value !== 'object' || value.algorithm !== 'HMAC-SHA-256' ||
      typeof value.keyVersion !== 'string' || !KEY_VERSION.test(value.keyVersion) ||
      typeof value.value !== 'string' || !/^[a-f0-9]{64}$/.test(value.value)) {
    throw new Error('provider_fingerprint_invalid');
  }
  return value;
}

/**
 * Parse the dedicated Worker secret PROVIDER_FINGERPRINT_KEYRING.
 * JSON shape: {"activeKeyVersion":"v1","keys":{"v1":"<base64-32-byte-key>"}}.
 * This secret must be independent of VAULT_ENCRYPTION_KEY.
 */
export function parseProviderFingerprintKeyring(secretJson, vaultEncryptionKey) {
  if (typeof secretJson !== 'string' || secretJson.length === 0 || secretJson.length > 8192 ||
      typeof vaultEncryptionKey !== 'string' || vaultEncryptionKey.length === 0) {
    throw new Error('provider_fingerprint_keyring_invalid');
  }

  let parsed;
  try { parsed = JSON.parse(secretJson); } catch { throw new Error('provider_fingerprint_keyring_invalid'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) ||
      Object.keys(parsed).some((key) => !['activeKeyVersion', 'keys'].includes(key)) ||
      typeof parsed.activeKeyVersion !== 'string' || !KEY_VERSION.test(parsed.activeKeyVersion) ||
      !parsed.keys || typeof parsed.keys !== 'object' || Array.isArray(parsed.keys)) {
    throw new Error('provider_fingerprint_keyring_invalid');
  }

  const versions = Object.keys(parsed.keys).sort((a, b) => a.localeCompare(b));
  if (versions.length < 1 || versions.length > MAX_KEY_VERSIONS ||
      !versions.every((version) => KEY_VERSION.test(version)) ||
      !versions.includes(parsed.activeKeyVersion)) {
    throw new Error('provider_fingerprint_keyring_invalid');
  }

  const vaultBytes = decodeBase64(vaultEncryptionKey, 'provider_fingerprint_vault_key_invalid');
  if (vaultBytes.length !== 32) throw new Error('provider_fingerprint_vault_key_invalid');

  const keys = Object.create(null);
  const priorKeyBytes = [];
  for (const version of versions) {
    const bytes = decodeBase64(parsed.keys[version], 'provider_fingerprint_key_invalid');
    if (bytes.length !== 32) throw new Error('provider_fingerprint_key_invalid');
    if (bytesEqual(bytes, vaultBytes)) throw new Error('provider_fingerprint_key_separation_invalid');
    if (priorKeyBytes.some((prior) => bytesEqual(bytes, prior))) throw new Error('provider_fingerprint_key_versions_not_unique');
    priorKeyBytes.push(bytes);
    keys[version] = parsed.keys[version];
  }

  const keyring = Object.freeze({
    algorithm: 'HMAC-SHA-256',
    activeKeyVersion: parsed.activeKeyVersion,
    versions: Object.freeze(versions),
    keys: Object.freeze(keys)
  });
  PARSED_KEYRINGS.add(keyring);
  return keyring;
}

function assertKeyring(keyring) {
  if (!keyring || typeof keyring !== 'object' || !PARSED_KEYRINGS.has(keyring) || keyring.algorithm !== 'HMAC-SHA-256' ||
      !KEY_VERSION.test(String(keyring.activeKeyVersion || '')) ||
      !Array.isArray(keyring.versions) || keyring.versions.length < 1 ||
      keyring.versions.length > MAX_KEY_VERSIONS || !keyring.versions.includes(keyring.activeKeyVersion) ||
      new Set(keyring.versions).size !== keyring.versions.length ||
      !keyring.keys || typeof keyring.keys !== 'object' || Array.isArray(keyring.keys) ||
      Object.keys(keyring.keys).length !== keyring.versions.length ||
      keyring.versions.some((version) => typeof version !== 'string' || !KEY_VERSION.test(version) ||
        typeof keyring.keys[version] !== 'string')) {
    throw new Error('provider_fingerprint_keyring_invalid');
  }
  const decoded = keyring.versions.map((version) => decodeBase64(keyring.keys[version], 'provider_fingerprint_key_invalid'));
  if (decoded.some((bytes) => bytes.length !== 32) ||
      decoded.some((bytes, index) => decoded.slice(0, index).some((prior) => bytesEqual(bytes, prior)))) {
    throw new Error('provider_fingerprint_keyring_invalid');
  }
  return keyring;
}

function hex(bytes) {
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function fingerprintCandidates(value, purpose, provider, scopeType, keyring, cryptoProvider = globalThis.crypto) {
  assertKeyring(keyring);
  assertProvider(provider);
  if (typeof value !== 'string' || value.length < 1 || value.length > 1024 || /[\u0000-\u001f\u007f]/.test(value)) {
    throw new Error('provider_fingerprint_input_invalid');
  }
  if (!cryptoProvider?.subtle) throw new Error('provider_fingerprint_crypto_unavailable');

  const message = encoder.encode(JSON.stringify([
    'rxora-provider-fingerprint',
    1,
    purpose,
    provider,
    scopeType,
    value
  ]));
  const output = [];
  for (const keyVersion of keyring.versions) {
    const rawKey = decodeBase64(keyring.keys[keyVersion], 'provider_fingerprint_key_invalid');
    if (rawKey.length !== 32) throw new Error('provider_fingerprint_key_invalid');
    let imported;
    try {
      imported = await cryptoProvider.subtle.importKey(
        'raw', rawKey, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
      );
    } catch { throw new Error('provider_fingerprint_crypto_unavailable'); }
    let signature;
    try { signature = await cryptoProvider.subtle.sign('HMAC', imported, message); }
    catch { throw new Error('provider_fingerprint_crypto_unavailable'); }
    output.push({ algorithm: 'HMAC-SHA-256', keyVersion, value: hex(signature) });
  }
  return output;
}

export async function fingerprintCredentialCandidates(credential, provider, keyring, cryptoProvider = globalThis.crypto) {
  return fingerprintCandidates(credential, 'credential', provider, null, keyring, cryptoProvider);
}

export async function fingerprintCredential(credential, provider, keyring, cryptoProvider = globalThis.crypto) {
  const candidates = await fingerprintCredentialCandidates(credential, provider, keyring, cryptoProvider);
  return assertFingerprintValue(candidates.find((item) => item.keyVersion === keyring.activeKeyVersion));
}

export async function fingerprintPrincipalScopeCandidates(identifier, provider, scopeType, keyring, cryptoProvider = globalThis.crypto) {
  if (!PRINCIPAL_SCOPES.has(scopeType)) throw new Error('provider_fingerprint_scope_invalid');
  return fingerprintCandidates(identifier, 'principal-scope', provider, scopeType, keyring, cryptoProvider);
}

export async function fingerprintPrincipalScope(identifier, provider, scopeType, keyring, cryptoProvider = globalThis.crypto) {
  const candidates = await fingerprintPrincipalScopeCandidates(identifier, provider, scopeType, keyring, cryptoProvider);
  return assertFingerprintValue(candidates.find((item) => item.keyVersion === keyring.activeKeyVersion));
}

/** Build a canonical ProviderConnection without retaining the plaintext credential. */
export function createProviderConnectionRecord({
  id,
  provider,
  encryptedCredential,
  credentialFingerprint,
  createdAt = new Date().toISOString()
}) {
  const record = {
    schemaVersion: 1,
    type: 'providerConnection',
    id,
    provider,
    encryptedCredential,
    credentialFingerprint,
    connectionStatus: 'unverified',
    providerPrincipalRefs: [],
    verificationMetadata: { source: 'owner_configured', checkedAt: null, confidence: 'low' },
    createdAt,
    updatedAt: createdAt,
    lastVerifiedAt: null
  };
  return validateVersionedRegistryRecord(record);
}

/** Build a principal only when a stable provider-side identifier was verified. */
export function createProviderPrincipalRecord({
  id,
  provider,
  scopeType,
  scopeFingerprint,
  identitySource,
  confidence,
  verifiedAt,
  createdAt = verifiedAt,
  updatedAt = createdAt
}) {
  const record = {
    schemaVersion: 1,
    type: 'providerPrincipal',
    id,
    provider,
    scopeType,
    scopeFingerprint,
    identitySource,
    confidence,
    verifiedAt,
    createdAt,
    updatedAt
  };
  return validateVersionedRegistryRecord(record);
}

/** Link only a verified principal from the same provider; never infer identity by provider name. */
export function linkProviderPrincipal(connection, principal, updatedAt = new Date().toISOString()) {
  validateVersionedRegistryRecord(connection);
  validateVersionedRegistryRecord(principal);
  if (connection.type !== 'providerConnection' || principal.type !== 'providerPrincipal') {
    throw new Error('provider_principal_link_type_invalid');
  }
  if (connection.provider !== principal.provider) throw new Error('provider_principal_provider_mismatch');
  if (principal.confidence !== 'high' || !principal.verifiedAt) throw new Error('provider_principal_not_verified');
  if (!Number.isFinite(Date.parse(updatedAt)) || Date.parse(updatedAt) < Date.parse(connection.updatedAt) ||
      Date.parse(updatedAt) < Date.parse(principal.verifiedAt)) {
    throw new Error('provider_principal_link_timestamp_invalid');
  }
  if (!Array.isArray(connection.providerPrincipalRefs) || typeof principal.id !== 'string' || principal.id.length === 0) {
    throw new Error('provider_principal_link_invalid');
  }
  const next = {
    ...connection,
    providerPrincipalRefs: [...new Set([...connection.providerPrincipalRefs, principal.id])],
    updatedAt
  };
  return validateVersionedRegistryRecord(next);
}
