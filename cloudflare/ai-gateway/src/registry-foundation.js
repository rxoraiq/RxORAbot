const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const SAFE_PROVIDER = /^[a-z][a-z0-9-]{0,39}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;

const FAMILIES = Object.freeze({
  providerConnection: { prefix: 'providerConnection:v1', fields: ['id'] },
  providerPrincipal: { prefix: 'providerPrincipal:v1', fields: ['id'] },
  providerModelDefinition: { prefix: 'providerModelDefinition:v1', fields: ['id'] },
  connectionModelAccess: { prefix: 'connectionModelAccess:v1', fields: ['providerConnectionId', 'providerModelDefinitionId'] },
  providerQuota: { prefix: 'providerQuota:v1', fields: ['id'] },
  quotaBucketBinding: { prefix: 'quotaBucketBinding:v1', fields: ['subjectType', 'subjectId', 'quotaBucketId'] },
  quotaReservation: { prefix: 'quotaReservation:v1', fields: ['quotaBucketId', 'id'] },
  routerPolicy: { prefix: 'routerPolicy:v1', fields: ['id'] },
  routerActivity: { prefix: 'routerActivity:v1', fields: ['bucket', 'requestId'] },
  migration: { prefix: 'migration:v1', fields: ['id'] }
});

const SUBJECT_TYPES = new Set(['providerConnection', 'providerPrincipal', 'providerModelDefinition', 'connectionModelAccess']);
const RESERVATION_STATES = new Set(['pending', 'dispatching', 'committed', 'released', 'expired', 'uncertain']);
const AVAILABILITY = new Set(['available', 'unavailable', 'unknown']);
const CONFIDENCE = new Set(['high', 'medium', 'low']);

function assertObject(value, code = 'registry_record_invalid') {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(code);
}
function assertId(value, code = 'registry_record_invalid') {
  if (typeof value !== 'string' || !SAFE_ID.test(value)) throw new Error(code);
  return value;
}
function assertIndexValue(value) {
  if (typeof value !== 'string' || value.length < 1 || value.length > 200 || !/^[A-Za-z0-9._-]+$/.test(value)) throw new Error('registry_index_value_invalid');
  return value;
}
function assertProvider(value) {
  if (typeof value !== 'string' || !SAFE_PROVIDER.test(value)) throw new Error('registry_provider_invalid');
  return value;
}
function assertDate(value, code = 'registry_timestamp_invalid') {
  if (typeof value !== 'string' || !ISO_DATE.test(value) || !Number.isFinite(Date.parse(value))) throw new Error(code);
  return Date.parse(value);
}
function assertFingerprint(value, code) {
  assertObject(value, code);
  if (Object.keys(value).some((key) => !['algorithm', 'keyVersion', 'value'].includes(key)) ||
      value.algorithm !== 'HMAC-SHA-256' || typeof value.keyVersion !== 'string' || !/^[A-Za-z0-9._-]{1,40}$/.test(value.keyVersion) || typeof value.value !== 'string' || !/^[a-f0-9]{64}$/.test(value.value)) throw new Error(code);
  return value;
}
function assertNonNegativeNumber(value, code) {
  if (value !== null && (typeof value !== 'number' || !Number.isFinite(value) || value < 0)) throw new Error(code);
}

export const REGISTRY_RECORD_FAMILIES = Object.freeze(Object.keys(FAMILIES));

export function registryRecordStoragePrefix(type) {
  if (typeof type !== 'string' || !Object.hasOwn(FAMILIES, type)) throw new Error('registry_record_type_invalid');
  return FAMILIES[type].prefix + ':';
}

export function registryRecordStorageKey(type, record) {
  if (typeof type !== 'string' || !Object.hasOwn(FAMILIES, type)) throw new Error('registry_record_type_invalid');
  const family = FAMILIES[type];
  assertObject(record);
  const parts = family.fields.map((field) => assertId(record[field]));
  return `${family.prefix}:${parts.join(':')}`;
}

export function validateVersionedRegistryRecord(record) {
  assertObject(record);
  if (record.schemaVersion !== 1 || typeof record.type !== 'string' || !Object.hasOwn(FAMILIES, record.type)) throw new Error('registry_record_schema_invalid');
  for (const forbidden of ['apiKey', 'rawCredential', 'decryptedCredential', 'secretKey', 'accessToken', 'credential', 'rawScopeIdentifier', 'scopeIdentifier', 'scopeId', 'accountId', 'accountIdentifier', 'providerAccountId', 'organizationId', 'providerOrganizationId', 'projectId', 'providerProjectId', 'workspaceId', 'rawProviderIdentifier']) {
    if (Object.hasOwn(record, forbidden)) throw new Error('registry_plaintext_secret_forbidden');
  }
  registryRecordStorageKey(record.type, record);

  switch (record.type) {
    case 'providerConnection': {
      assertProvider(record.provider);
      assertFingerprint(record.credentialFingerprint, 'registry_credential_fingerprint_invalid');
      assertObject(record.encryptedCredential, 'registry_credential_envelope_invalid');
      if (Object.keys(record.encryptedCredential).some((key) => !['algorithm', 'iv', 'ciphertext'].includes(key)) || record.encryptedCredential.algorithm !== 'AES-256-GCM' || typeof record.encryptedCredential.iv !== 'string' || !record.encryptedCredential.iv || typeof record.encryptedCredential.ciphertext !== 'string' || !record.encryptedCredential.ciphertext) throw new Error('registry_credential_envelope_invalid');
      if (Object.keys(record).some((key) => !['schemaVersion', 'type', 'id', 'provider', 'encryptedCredential', 'credentialFingerprint', 'connectionStatus', 'providerPrincipalRefs', 'verificationMetadata', 'createdAt', 'updatedAt', 'lastVerifiedAt'].includes(key))) throw new Error('registry_connection_field_invalid');
      if (typeof record.connectionStatus !== 'string' || !record.connectionStatus.trim() || record.connectionStatus.length > 40) throw new Error('registry_connection_status_invalid');
      if (!Array.isArray(record.providerPrincipalRefs) || record.providerPrincipalRefs.length > 32 ||
          record.providerPrincipalRefs.some((value) => typeof value !== 'string' || !SAFE_ID.test(value)) ||
          new Set(record.providerPrincipalRefs).size !== record.providerPrincipalRefs.length) {
        throw new Error('registry_connection_principal_refs_invalid');
      }
      assertObject(record.verificationMetadata, 'registry_connection_verification_metadata_invalid');
      if (Object.keys(record.verificationMetadata).some((key) => !['source', 'checkedAt', 'confidence'].includes(key)) ||
          !['owner_configured', 'provider_api', 'validated_metadata'].includes(record.verificationMetadata.source) ||
          !(record.verificationMetadata.checkedAt === null || Number.isFinite(assertDate(record.verificationMetadata.checkedAt))) ||
          !CONFIDENCE.has(record.verificationMetadata.confidence)) {
        throw new Error('registry_connection_verification_metadata_invalid');
      }
      const createdAt = assertDate(record.createdAt);
      const updatedAt = assertDate(record.updatedAt);
      if (updatedAt < createdAt || (record.verificationMetadata.checkedAt !== null &&
          (assertDate(record.verificationMetadata.checkedAt) < createdAt || assertDate(record.verificationMetadata.checkedAt) > updatedAt))) {
        throw new Error('registry_connection_timestamp_invalid');
      }
      if (!(record.lastVerifiedAt === null || (assertDate(record.lastVerifiedAt) >= createdAt && assertDate(record.lastVerifiedAt) <= updatedAt))) {
        throw new Error('registry_connection_timestamp_invalid');
      }
      break;
    }
    case 'providerPrincipal':
      assertProvider(record.provider);
      if (!['account', 'organization', 'project', 'workspace', 'provider_specific'].includes(record.scopeType)) throw new Error('registry_principal_scope_invalid');
      if (Object.keys(record).some((key) => !['schemaVersion', 'type', 'id', 'provider', 'scopeType', 'scopeFingerprint', 'identitySource', 'confidence', 'verifiedAt', 'createdAt', 'updatedAt'].includes(key))) throw new Error('registry_principal_field_invalid');
      if (!['provider_api', 'owner_verified', 'validated_metadata'].includes(record.identitySource)) throw new Error('registry_principal_source_invalid');
      if (!CONFIDENCE.has(record.confidence)) throw new Error('registry_confidence_invalid');
      assertFingerprint(record.scopeFingerprint, 'registry_principal_fingerprint_invalid');
      const principalVerifiedAt = assertDate(record.verifiedAt);
      const principalCreatedAt = assertDate(record.createdAt);
      const principalUpdatedAt = assertDate(record.updatedAt);
      if (principalUpdatedAt < principalCreatedAt || principalVerifiedAt < principalCreatedAt || principalVerifiedAt > principalUpdatedAt) throw new Error('registry_principal_timestamp_invalid');
      break;
    case 'providerModelDefinition':
      assertProvider(record.provider);
      if (typeof record.providerModelId !== 'string' || !record.providerModelId.trim() || record.providerModelId.length > 160) throw new Error('registry_model_identity_invalid');
      if (!['active', 'deprecated', 'disabled'].includes(record.modelLifecycleStatus)) throw new Error('registry_model_status_invalid');
      break;
    case 'connectionModelAccess':
      assertId(record.providerConnectionId);
      assertId(record.providerModelDefinitionId);
      if (!AVAILABILITY.has(record.availability)) throw new Error('registry_model_availability_invalid');
      break;
    case 'providerQuota': {
      assertProvider(record.provider);
      if (!['key', 'model', 'account', 'organization', 'project', 'workspace', 'provider_specific'].includes(record.scopeType) || !SUBJECT_TYPES.has(record.scopeRef?.type)) throw new Error('registry_quota_scope_invalid');
      assertId(record.scopeRef.id);
      if (typeof record.limitType !== 'string' || !record.limitType || typeof record.unit !== 'string' || !record.unit || typeof record.window !== 'string' || !record.window) throw new Error('registry_quota_shape_invalid');
      assertNonNegativeNumber(record.limit, 'registry_quota_value_invalid');
      assertNonNegativeNumber(record.remaining, 'registry_quota_value_invalid');
      const observedAt = assertDate(record.observedAt);
      const expiresAt = assertDate(record.expiresAt);
      if (expiresAt <= observedAt || !CONFIDENCE.has(record.confidence)) throw new Error('registry_quota_freshness_invalid');
      break;
    }
    case 'quotaBucketBinding':
      if (!SUBJECT_TYPES.has(record.subjectType)) throw new Error('registry_quota_subject_invalid');
      assertId(record.subjectId);
      assertId(record.quotaBucketId);
      break;
    case 'quotaReservation':
      assertId(record.quotaBucketId);
      if (typeof record.idempotencyKey !== 'string' || !record.idempotencyKey || record.idempotencyKey.length > 200) throw new Error('registry_idempotency_key_invalid');
      if (typeof record.units !== 'number' || !Number.isFinite(record.units) || record.units <= 0) throw new Error('registry_reservation_units_invalid');
      const createdAt = assertDate(record.createdAt);
      const expiresAt = assertDate(record.expiresAt);
      if (expiresAt <= createdAt) throw new Error('registry_reservation_expiry_invalid');
      if (!RESERVATION_STATES.has(record.state)) throw new Error('registry_reservation_state_invalid');
      break;
    case 'routerPolicy':
      if (record.id !== 'active') throw new Error('registry_router_policy_id_invalid');
      break;
    case 'routerActivity':
      assertId(record.bucket);
      assertId(record.requestId);
      break;
    case 'migration':
      if (typeof record.migrationId !== 'string' || record.migrationId !== record.id) throw new Error('registry_migration_id_invalid');
      if (typeof record.status !== 'string' || !record.status.trim() || record.status.length > 40) throw new Error('registry_migration_status_invalid');
      break;
    default:
      throw new Error('registry_record_type_invalid');
  }
  return record;
}

function indexDescriptors(record) {
  switch (record.type) {
    case 'providerConnection': return [['providerConnectionIndex:v1', record.provider]];
    case 'providerPrincipal': return record.scopeFingerprint ? [[`providerPrincipalIndex:v1:${record.provider}`, record.scopeFingerprint.value]] : [];
    case 'providerModelDefinition': return [['providerModelIndex:v1', record.provider]];
    case 'connectionModelAccess': return [['connectionModelAccessIndex:v1', record.providerConnectionId]];
    case 'quotaBucketBinding': return [
      ['quotaBucketBindingSubjectIndex:v1', `${record.subjectType}.${record.subjectId}`],
      ['quotaBucketBindingBucketIndex:v1', record.quotaBucketId]
    ];
    case 'quotaReservation': return [['quotaReservationIndex:v1', record.quotaBucketId]];
    case 'routerActivity': return [['routerActivityIndex:v1', record.bucket]];
    default: return [];
  }
}

export function buildRegistryIndexEntries(records) {
  if (!Array.isArray(records)) throw new Error('registry_index_input_invalid');
  const indexes = new Map();
  for (const record of records) {
    validateVersionedRegistryRecord(record);
    const recordKey = registryRecordStorageKey(record.type, record);
    for (const [prefix, value] of indexDescriptors(record)) {
      const indexKey = `${prefix}:${assertIndexValue(value)}`;
      if (!indexes.has(indexKey)) indexes.set(indexKey, new Set());
      indexes.get(indexKey).add(recordKey);
    }
  }
  return [...indexes.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, values]) => ({ key, recordKeys: [...values].sort((a, b) => a.localeCompare(b)) }));
}
