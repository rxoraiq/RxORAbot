import {
  validatePriceRecord,
  validateSourceReference
} from './contracts.js';
import {
  getSourceById,
  isSourceEligibleForCommercialIngestion
} from './source-registry.js';

export const IMPORT_PIPELINE_VERSION = '1.0.0';

export const IMPORT_STREAMS = Object.freeze({
  IDENTITY_REFERENCE: 'identity-reference',
  PRICE_OBSERVATION: 'price-observation',
  CLINICAL_FACT: 'clinical-fact'
});

const isText = (value) => typeof value === 'string' && value.trim().length > 0;
const isDate = (value) => isText(value) && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
const ALLOWED_IDENTITY_SOURCES = new Set([
  'FDA-OPENFDA-SPL',
  'NLM-RXNORM-CURRENT-PRESCRIBABLE'
]);

function basePreview(batch, status, errors, acceptedRecords = [], rejectedRecords = []) {
  return Object.freeze({
    pipelineVersion: IMPORT_PIPELINE_VERSION,
    batchId: batch?.batchId ?? null,
    status,
    approvedForCommit: false,
    writesPerformed: false,
    requiresHumanReview: true,
    sourceId: batch?.sourceId ?? null,
    sourceVersion: batch?.sourceVersion ?? null,
    sourceLocator: batch?.sourceLocator ?? null,
    sourceArtifactSha256: batch?.sourceArtifactSha256 ?? null,
    retrievedAt: batch?.retrievedAt ?? null,
    stream: batch?.stream ?? null,
    summary: {
      received: Array.isArray(batch?.records) ? batch.records.length : 0,
      acceptedForStaging: acceptedRecords.length,
      rejected: rejectedRecords.length
    },
    errors,
    acceptedRecords,
    rejectedRecords
  });
}

function validateBatchHeader(batch) {
  const errors = [];
  if (!batch || typeof batch !== 'object' || Array.isArray(batch)) {
    return ['batch must be an object'];
  }
  if (!isText(batch.batchId)) errors.push('batchId is required');
  if (!isText(batch.sourceId)) errors.push('sourceId is required');
  if (!isText(batch.sourceVersion)) errors.push('sourceVersion is required');
  if (!isText(batch.sourceLocator)) errors.push('sourceLocator is required');
  if (!/^[a-f0-9]{64}$/i.test(batch.sourceArtifactSha256 || '')) errors.push('sourceArtifactSha256 must be a 64-character SHA-256 hex digest');
  if (!isDate(batch.retrievedAt)) errors.push('retrievedAt must be YYYY-MM-DD');
  if (!Object.values(IMPORT_STREAMS).includes(batch.stream)) errors.push('stream is unsupported');
  if (!isText(batch.jurisdiction)) errors.push('jurisdiction is required');
  if (!Array.isArray(batch.records)) errors.push('records must be an array');
  else if (batch.records.length === 0) errors.push('records must contain at least one item');
  return errors;
}

function sourceCoversJurisdiction(source, jurisdiction) {
  return source?.jurisdiction?.includes('GLOBAL') || source?.jurisdiction?.includes(jurisdiction);
}

function sourceCanProvideIdentity(sourceId) {
  return ALLOWED_IDENTITY_SOURCES.has(sourceId);
}

function identityCandidateErrors(record, source, batch) {
  const errors = [];
  if (!record || typeof record !== 'object' || Array.isArray(record)) return ['record must be an object'];
  if (!isText(record.externalId)) errors.push('externalId is required');
  if (!isText(record.displayName)) errors.push('displayName is required');
  if (!isText(record.locator)) errors.push('record locator is required');
  if (!isText(record.jurisdiction)) errors.push('record jurisdiction is required');
  if (!sourceCoversJurisdiction(source, record.jurisdiction)) errors.push('record jurisdiction is outside source scope');
  if (record.jurisdiction !== batch.jurisdiction) errors.push('record jurisdiction must match batch jurisdiction');
  if (record.facts?.length || record.clinicalFacts?.length || record.dosing || record.interactions) {
    errors.push('identity stream cannot contain clinical facts, dosing, or interaction data');
  }
  if (record.labelSections || record.fullLabelText || record.monographText) {
    errors.push('identity stream cannot import full label or monograph text');
  }
  return errors;
}

function normalizeIdentityCandidate(record, batch) {
  const evidence = {
    sourceId: batch.sourceId,
    sourceVersion: batch.sourceVersion,
    locator: record.locator,
    retrievedAt: batch.retrievedAt
  };
  return {
    id: `${batch.sourceId}:${record.externalId}`,
    externalId: record.externalId,
    displayName: record.displayName.trim(),
    genericName: isText(record.genericName) ? record.genericName.trim() : null,
    brandNames: Array.isArray(record.brandNames) ? record.brandNames.filter(isText) : [],
    synonyms: Array.isArray(record.synonyms) ? record.synonyms.filter(isText) : [],
    ingredients: Array.isArray(record.ingredients) ? record.ingredients.filter(isText) : [],
    dosageForm: isText(record.dosageForm) ? record.dosageForm : null,
    strengthDisplay: isText(record.strengthDisplay) ? record.strengthDisplay : null,
    manufacturerNames: Array.isArray(record.manufacturerNames) ? record.manufacturerNames.filter(isText) : [],
    identityAttributes: Array.isArray(record.identityAttributes)
      ? record.identityAttributes.filter((item) => item && isText(item.name) && isText(item.value)).slice(0, 100)
      : [],
    routes: Array.isArray(record.routes) ? record.routes.filter(isText) : [],
    productTypes: Array.isArray(record.productTypes) ? record.productTypes.filter(isText) : [],
    termTypes: Array.isArray(record.termTypes) ? record.termTypes.filter(isText) : [],
    sourceVocabularies: Array.isArray(record.sourceVocabularies) ? record.sourceVocabularies.filter(isText) : [],
    productIdentifiers: Array.isArray(record.productIdentifiers)
      ? record.productIdentifiers.filter((item) => item && isText(item.system) && isText(item.value) && item.jurisdiction === 'US').slice(0, 100)
      : [],
    rxNormRelationships: Array.isArray(record.rxNormRelationships)
      ? record.rxNormRelationships.filter((item) => item && isText(item.relatedRxCui || item.targetRxCui)).slice(0, 250)
      : [],
    relationshipCount: Number.isInteger(record.relationshipCount) ? record.relationshipCount : (Array.isArray(record.rxNormRelationships) ? record.rxNormRelationships.length : 0),
    jurisdiction: record.jurisdiction,
    sourceKind: record.sourceKind || null,
    candidateOnly: true,
    marketMatchStatus: record.jurisdiction === 'IQ' ? 'unverified-local-candidate' : 'foreign-reference-only',
    clinicalStatus: 'unavailable',
    labelTextImported: false,
    evidence
  };
}

function processIdentityBatch(batch, source) {
  const errors = [];
  if (source.id === 'NLM-RXNORM-CURRENT-PRESCRIBABLE'
      && (Number(batch.parserCounts?.totalRelationshipRows ?? 0) > 0
        || Number(batch.parserCounts?.skippedRelationshipRows ?? 0) > 0)
      && Number(batch.parserCounts?.retainedRelationshipEdges ?? 0) === 0) {
    return basePreview(
      batch,
      'needs-correction',
      ['RxNorm parser retained zero relationship edges from a non-empty RXNREL file; rebuild and inspect relationship diagnostics before staging.'],
      [],
      batch.records.map((record, index) => ({ index, externalId: record?.externalId ?? null, reason: 'rxnorm_relationship_extraction_empty' }))
    );
  }
  const accepted = [];
  const rejected = [];
  const seen = new Set();
  if (!sourceCanProvideIdentity(source.id)) {
    return basePreview(batch, 'blocked', ['source is not approved for identity-reference import'], [], batch.records.map((record, index) => ({ index, reason: 'source_not_approved_for_identity_import' })));
  }
  if (!isSourceEligibleForCommercialIngestion(source)) {
    return basePreview(batch, 'blocked', ['source reuse / ingestion permission is not approved'], [], batch.records.map((record, index) => ({ index, reason: 'source_permission_not_approved' })));
  }
  if (!sourceCoversJurisdiction(source, batch.jurisdiction)) {
    return basePreview(batch, 'blocked', ['source does not cover the declared batch jurisdiction'], [], batch.records.map((record, index) => ({ index, reason: 'source_jurisdiction_mismatch' })));
  }

  batch.records.forEach((record, index) => {
    const recordErrors = identityCandidateErrors(record, source, batch);
    const key = isText(record?.externalId) ? `${source.id}:${record.externalId}` : null;
    if (key && seen.has(key)) recordErrors.push('duplicate externalId in the same batch');
    if (key) seen.add(key);
    if (recordErrors.length) {
      rejected.push({ index, externalId: record?.externalId ?? null, errors: recordErrors });
      return;
    }
    accepted.push(normalizeIdentityCandidate(record, batch));
  });

  if (rejected.length) errors.push('one or more records failed identity validation');
  return basePreview(batch, rejected.length ? 'needs-correction' : 'ready-for-review', errors, accepted, rejected);
}

function processPriceBatch(batch, source) {
  const rejected = [];
  const accepted = [];
  const sourceExpectedKind = source.id === 'IQ-KIMADIA-AWARD-PRICES'
    ? 'procurement-award'
    : source.id === 'IQ-GUDEA'
      ? 'official-patient-price'
      : null;

  if (!sourceExpectedKind) {
    return basePreview(batch, 'blocked', ['source is not registered for this price category'], [], batch.records.map((record, index) => ({ index, reason: 'price_source_not_approved' })));
  }
  if (!isSourceEligibleForCommercialIngestion(source)) {
    return basePreview(batch, 'blocked', ['price source has unresolved commercial reuse / ingestion permission'], [], batch.records.map((record, index) => ({ index, reason: 'source_permission_not_approved' })));
  }
  if (batch.jurisdiction !== 'IQ') {
    return basePreview(batch, 'blocked', ['Iraqi price imports must use IQ jurisdiction'], [], batch.records.map((record, index) => ({ index, reason: 'price_jurisdiction_mismatch' })));
  }

  batch.records.forEach((record, index) => {
    const errors = [];
    const normalized = {
      ...record,
      evidence: {
        ...record?.evidence,
        sourceId: batch.sourceId,
        sourceVersion: batch.sourceVersion,
        retrievedAt: batch.retrievedAt
      }
    };
    const validation = validatePriceRecord(normalized);
    errors.push(...validation.errors);
    if (record?.priceKind !== sourceExpectedKind) errors.push(`priceKind must be ${sourceExpectedKind} for this source`);
    if (record?.jurisdiction !== 'IQ') errors.push('price record must use IQ jurisdiction');
    if (errors.length) rejected.push({ index, id: record?.id ?? null, errors });
    else accepted.push({ ...normalized, publicationStatus: 'pending-review', candidateOnly: true });
  });

  return basePreview(batch, rejected.length ? 'needs-correction' : 'ready-for-review', rejected.length ? ['one or more price records failed validation'] : [], accepted, rejected);
}

/**
 * Validate and preview a local import batch. This function never writes to the
 * catalogue, database, network, or filesystem. Clinical facts are blocked until
 * an eligible clinical source and pharmacist-approved ingestion workflow exist.
 */
export function previewMedicalKnowledgeImport(batch) {
  const headerErrors = validateBatchHeader(batch);
  if (headerErrors.length) return basePreview(batch, 'invalid-batch', headerErrors);

  const source = getSourceById(batch.sourceId);
  if (!source) return basePreview(batch, 'blocked', ['sourceId is not registered']);

  const headerEvidence = validateSourceReference({
    sourceId: batch.sourceId,
    sourceVersion: batch.sourceVersion,
    locator: batch.sourceLocator || batch.batchId,
    retrievedAt: batch.retrievedAt
  });
  if (!headerEvidence.valid) return basePreview(batch, 'invalid-batch', headerEvidence.errors);

  if (batch.stream === IMPORT_STREAMS.CLINICAL_FACT) {
    return basePreview(
      batch,
      'blocked',
      ['clinical fact ingestion is disabled: no registered source is currently approved for Iraqi clinical decision support and pharmacist-governed activation'],
      [],
      batch.records.map((record, index) => ({ index, id: record?.id ?? null, reason: 'clinical_source_or_review_gate_not_satisfied' }))
    );
  }

  if (batch.stream === IMPORT_STREAMS.IDENTITY_REFERENCE) return processIdentityBatch(batch, source);
  if (batch.stream === IMPORT_STREAMS.PRICE_OBSERVATION) return processPriceBatch(batch, source);
  return basePreview(batch, 'blocked', ['unsupported import stream']);
}

export function summarizeImportPreview(preview) {
  if (!preview || typeof preview !== 'object') throw new TypeError('preview is required');
  return [
    `Batch: ${preview.batchId ?? 'unknown'}`,
    `Status: ${preview.status}`,
    `Received: ${preview.summary?.received ?? 0}`,
    `Ready for staging review: ${preview.summary?.acceptedForStaging ?? 0}`,
    `Rejected: ${preview.summary?.rejected ?? 0}`,
    'Approved for commit: no',
    'Writes performed: no',
    ...(preview.errors ?? []).map((error) => `Error: ${error}`)
  ].join('\n');
}
