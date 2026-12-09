import test from 'node:test';
import assert from 'node:assert/strict';
import {
  IMPORT_STREAMS,
  previewMedicalKnowledgeImport,
  parseRxNormConsoRow,
  parseRxNormConsoLines,
  normalizeOpenFdaSplResult,
  normalizeOpenFdaSplResponse
} from '../tgcloud/lib/medical-knowledge/index.js';

const rxnormBatch = (records = []) => ({
  batchId: 'rxnorm-cpc-test-20261209',
  sourceId: 'NLM-RXNORM-CURRENT-PRESCRIBABLE',
  sourceVersion: 'test-release-2026-12-09',
  sourceLocator: 'RXNCONSO.RRF',
  sourceArtifactSha256: 'a'.repeat(64),
  retrievedAt: '2026-12-09',
  stream: IMPORT_STREAMS.IDENTITY_REFERENCE,
  jurisdiction: 'US',
  records
});

test('import preview is non-writing and never approves records for commit', () => {
  const preview = previewMedicalKnowledgeImport(rxnormBatch([{
    externalId: 'RXCUI:123', displayName: 'Example ingredient', locator: 'RXNCONSO.RRF|RXCUI=123', jurisdiction: 'US'
  }]));
  assert.equal(preview.status, 'ready-for-review');
  assert.equal(preview.approvedForCommit, false);
  assert.equal(preview.writesPerformed, false);
  assert.equal(preview.acceptedRecords[0].candidateOnly, true);
  assert.equal(preview.acceptedRecords[0].clinicalStatus, 'unavailable');
});

test('identity reference from US source cannot be relabelled as an Iraqi product', () => {
  const preview = previewMedicalKnowledgeImport({
    ...rxnormBatch([{ externalId: 'RXCUI:123', displayName: 'Example', locator: 'RXNCONSO.RRF|RXCUI=123', jurisdiction: 'IQ' }]),
    jurisdiction: 'IQ'
  });
  assert.equal(preview.status, 'blocked');
});

test('identity import rejects clinical facts and full label text', () => {
  const preview = previewMedicalKnowledgeImport(rxnormBatch([{
    externalId: 'RXCUI:123', displayName: 'Example', locator: 'RXNCONSO.RRF|RXCUI=123', jurisdiction: 'US',
    facts: [{ domain: 'dose', status: 'verified' }]
  }]));
  assert.equal(preview.status, 'needs-correction');
  assert.match(preview.rejectedRecords[0].errors.join(' '), /clinical facts/);
});

test('restricted Iraqi GUDEA identity import is blocked until written reuse permission', () => {
  const preview = previewMedicalKnowledgeImport({
    batchId: 'gudea-local-test', sourceId: 'IQ-GUDEA', sourceVersion: 'portal-view',
    sourceLocator: 'manual QR validation', sourceArtifactSha256: 'b'.repeat(64), retrievedAt: '2026-12-09',
    stream: IMPORT_STREAMS.IDENTITY_REFERENCE, jurisdiction: 'IQ',
    records: [{ externalId: 'QR-1', displayName: 'Example', jurisdiction: 'IQ' }]
  });
  assert.equal(preview.status, 'blocked');
  assert.equal(preview.summary.acceptedForStaging, 0);
});

test('KIMADIA price import is blocked while bulk reuse terms are unresolved', () => {
  const preview = previewMedicalKnowledgeImport({
    batchId: 'kimadia-test', sourceId: 'IQ-KIMADIA-AWARD-PRICES', sourceVersion: 'notice-2026',
    sourceLocator: 'award table', sourceArtifactSha256: 'c'.repeat(64), retrievedAt: '2026-12-09', stream: IMPORT_STREAMS.PRICE_OBSERVATION,
    jurisdiction: 'IQ', records: [{ id: 'P1', productId: 'M1', locator: 'award table row 1', amount: 100, currency: 'IQD', priceKind: 'procurement-award', packBasis: 'per pack', jurisdiction: 'IQ', observedAt: '2026-12-09' }]
  });
  assert.equal(preview.status, 'blocked');
  assert.equal(preview.summary.acceptedForStaging, 0);
});

test('clinical fact import is blocked even when a caller marks it verified', () => {
  const preview = previewMedicalKnowledgeImport({
    batchId: 'clinical-test', sourceId: 'FDA-OPENFDA-SPL', sourceVersion: 'v1', sourceLocator: 'label', sourceArtifactSha256: 'd'.repeat(64),
    retrievedAt: '2026-12-09', stream: IMPORT_STREAMS.CLINICAL_FACT, jurisdiction: 'US',
    records: [{ id: 'F1', status: 'verified', domain: 'dose', value: { amount: 1 } }]
  });
  assert.equal(preview.status, 'blocked');
  assert.equal(preview.approvedForCommit, false);
});

test('identity batch rejects duplicate external IDs', () => {
  const record = { externalId: 'RXCUI:123', displayName: 'Example', locator: 'RXNCONSO.RRF|RXCUI=123', jurisdiction: 'US' };
  const preview = previewMedicalKnowledgeImport(rxnormBatch([record, record]));
  assert.equal(preview.status, 'needs-correction');
  assert.equal(preview.summary.acceptedForStaging, 1);
  assert.equal(preview.summary.rejected, 1);
});

test('batch requires exact version, locator and retrieval date', () => {
  const preview = previewMedicalKnowledgeImport({ ...rxnormBatch([]), sourceVersion: '', sourceLocator: '', sourceArtifactSha256: '' });
  assert.equal(preview.status, 'invalid-batch');
});

test('RxNorm parser keeps eligible RxNorm identity rows only', () => {
  const row = ['123', 'ENG', 'P', '', '', '', 'Y', '', '', '', '', 'RXNORM', 'IN', 'C123', 'Example ingredient', '0', 'N', '4096', ''].join('|');
  const parsed = parseRxNormConsoRow(row);
  assert.equal(parsed.externalId, 'RXCUI:123');
  assert.equal(parsed.displayName, 'Example ingredient');
  assert.equal(parsed.jurisdiction, 'US');
  const suppressed = row.replace('|N|4096|', '|Y|4096|');
  assert.equal(parseRxNormConsoRow(suppressed), null);
});

test('RxNorm parser groups synonym rows by RxCUI without creating clinical facts', () => {
  const rowA = ['123', 'ENG', 'P', '', '', '', 'Y', '', '', '', '', 'RXNORM', 'IN', 'C123', 'Example ingredient', '0', 'N', '4096', ''].join('|');
  const rowB = ['123', 'ENG', 'S', '', '', '', 'N', '', '', '', '', 'RXNORM', 'IN', 'C123', 'Example synonym', '0', 'N', '4096', ''].join('|');
  const result = parseRxNormConsoLines([rowA, rowB]);
  assert.equal(result.parsedConcepts, 1);
  assert.equal(result.records[0].synonyms.length, 2);
  assert.match(result.records[0].locator, /RXNCONSO/);
  assert.equal('facts' in result.records[0], false);
});

test('openFDA adapter normalizes narrow identity metadata only', () => {
  const record = normalizeOpenFdaSplResult({ openfda: {
    spl_set_id: ['set-1'], generic_name: ['Example ingredient'], brand_name: ['Example Brand'],
    manufacturer_name: ['Example Manufacturer'], route: ['ORAL'], dosage_form: ['TABLET'],
    package_ndc: ['00000-0000-00']
  } });
  assert.equal(record.externalId, 'FDA-SPL:set-1');
  assert.equal(record.jurisdiction, 'US');
  assert.equal(record.labelTextImported, false);
  assert.equal(record.clinicalStatus, 'unavailable');
  assert.equal('facts' in record, false);
});

test('openFDA identity batch can only be staged as US reference metadata', () => {
  const normalized = normalizeOpenFdaSplResult({ openfda: {
    spl_set_id: ['spl-abc'], generic_name: ['Example'], brand_name: ['Example Brand']
  } });
  const preview = previewMedicalKnowledgeImport({
    batchId: 'openfda-spl-test', sourceId: 'FDA-OPENFDA-SPL', sourceVersion: 'test-version',
    sourceLocator: 'drug/label.json', sourceArtifactSha256: 'e'.repeat(64), retrievedAt: '2026-12-09',
    stream: IMPORT_STREAMS.IDENTITY_REFERENCE, jurisdiction: 'US', records: [normalized]
  });
  assert.equal(preview.status, 'ready-for-review');
  assert.equal(preview.acceptedRecords[0].marketMatchStatus, 'foreign-reference-only');
  assert.equal(preview.acceptedRecords[0].clinicalStatus, 'unavailable');
});

test('empty import batches are invalid', () => {
  const preview = previewMedicalKnowledgeImport(rxnormBatch([]));
  assert.equal(preview.status, 'invalid-batch');
});

test('openFDA adapter skips results without stable SPL set ID', () => {
  const result = normalizeOpenFdaSplResponse({ results: [{ openfda: { brand_name: ['No set ID'] } }] });
  assert.equal(result.normalized, 0);
  assert.equal(result.skipped, 1);
});

test('RxNorm CPC parser retains source-coded relationship edges without interpreting them as clinical facts', async () => {
  const { parseRxNormReleaseFiles } = await import('../tgcloud/lib/medical-knowledge/index.js');
  const conso = ['123', 'ENG', 'P', '', '', '', 'Y', '', '', '', '', 'RXNORM', 'SCD', 'C123', 'Example 100 mg Oral Tablet', '0', 'N', '4096'].join('|');
  const relationFields = Array(16).fill('');
  relationFields[0] = '123';
  relationFields[3] = 'RO';
  relationFields[4] = '456';
  relationFields[7] = 'has_ingredient';
  relationFields[10] = 'RXNORM';
  relationFields[14] = 'N';
  relationFields[15] = '4096';
  const satFields = Array(13).fill('');
  satFields[0] = '123';
  satFields[8] = 'NDC';
  satFields[9] = 'RXNORM';
  satFields[10] = '00000-0000-00';
  satFields[11] = 'N';
  const result = parseRxNormReleaseFiles({ consoLines: [conso], relLines: [`${relationFields.join('|')}|`], satLines: [`${satFields.join('|')}|`] });
  assert.equal(result.parsedConcepts, 1);
  assert.equal(result.relationshipRows, 1);
  assert.equal(result.identifierRows, 1);
  assert.equal(result.records[0].rxNormRelationships[0].relationship, 'RO');
  assert.equal(result.records[0].rxNormRelationships[0].relationshipAttribute, 'has_ingredient');
  assert.equal(result.records[0].rxNormRelationships[0].targetRxCui, '456');
  assert.equal(result.records[0].rxNormRelationships[0].direction, 'RXCUI2_TO_RXCUI1');
  assert.equal(result.records[0].productIdentifiers[0].system, 'NDC');
  assert.equal(result.records[0].productIdentifiers[0].value, '00000-0000-00');
  assert.equal(result.records[0].productIdentifiers[0].jurisdiction, 'US');
  assert.equal('facts' in result.records[0], false);
});

test('RxNorm CPC parser follows the NLM RXNREL direction and retains either known endpoint', async () => {
  const { parseRxNormReleaseFiles } = await import('../tgcloud/lib/medical-knowledge/index.js');
  const conso = ['334291', 'ENG', 'P', '', '', '', 'Y', '', '', '', '', 'RXNORM', 'SCD', 'C334291', 'Example clinical drug', '0', 'N', '4096'].join('|');
  // NLM Technical Documentation sample row: RELA is the relationship of RXCUI2 to RXCUI1.
  const relationFields = Array(16).fill('');
  relationFields[0] = '334291';
  relationFields[2] = 'CUI';
  relationFields[3] = 'RO';
  relationFields[4] = '259711';
  relationFields[6] = 'CUI';
  relationFields[7] = 'consists_of';
  relationFields[8] = '4194504';
  relationFields[10] = 'RXNORM';
  relationFields[14] = 'N';
  relationFields[15] = '4096';
  const relation = `${relationFields.join('|')}|`;
  const result = parseRxNormReleaseFiles({ consoLines: [conso], relLines: [relation], satLines: [] });
  assert.equal(result.relationshipRows, 1);
  assert.equal(result.relationshipDiagnostics.vocabularyCounts.RXNORM, 1);
  assert.equal(result.records[0].rxNormRelationships[0].direction, 'RXCUI2_TO_RXCUI1');
  assert.equal(result.records[0].rxNormRelationships[0].rxCui1, '334291');
  assert.equal(result.records[0].rxNormRelationships[0].rxCui2, '259711');
  assert.equal(result.records[0].rxNormRelationships[0].relationshipAttribute, 'consists_of');
});

test('RxNorm CPC parser ignores suppressed relationships and non-identifier attributes', async () => {
  const { parseRxNormReleaseFiles } = await import('../tgcloud/lib/medical-knowledge/index.js');
  const conso = ['123', 'ENG', 'P', '', '', '', 'Y', '', '', '', '', 'RXNORM', 'IN', 'C123', 'Example ingredient', '0', 'N', '4096'].join('|');
  const relation = Array(16).fill('');
  relation[0] = '123'; relation[3] = 'RO'; relation[4] = '456'; relation[7] = 'has_ingredient'; relation[10] = 'RXNORM'; relation[14] = 'Y'; relation[15] = '4096';
  const attribute = Array(13).fill('');
  attribute[0] = '123'; attribute[8] = 'RXN_BOSS_STRENGTH'; attribute[9] = 'RXNORM'; attribute[10] = '100 mg'; attribute[11] = 'N';
  const result = parseRxNormReleaseFiles({ consoLines: [conso], relLines: [`${relation.join('|')}|`], satLines: [`${attribute.join('|')}|`] });
  assert.equal(result.relationshipRows, 0);
  assert.equal(result.identifierRows, 0);
  assert.deepEqual(result.records[0].rxNormRelationships, []);
  assert.deepEqual(result.records[0].productIdentifiers, []);
});

test('RxNorm CPC parser retains relationships when only RXCUI2 is in the accepted concept set', async () => {
  const { parseRxNormReleaseFiles } = await import('../tgcloud/lib/medical-knowledge/index.js');
  const conso = ['456', 'ENG', 'P', '', '', '', 'Y', '', '', '', '', 'RXNORM', 'IN', 'C456', 'Example ingredient', '0', 'N', '4096'].join('|');
  const relation = Array(16).fill('');
  relation[0] = '123'; // endpoint outside the filtered CPC concept set
  relation[3] = 'RO';
  relation[4] = '456'; // endpoint present in the CPC concept set
  relation[7] = 'has_ingredient';
  relation[8] = 'RUI-1';
  relation[10] = 'RXNORM';
  relation[14] = 'N';
  relation[15] = '4096';
  const result = parseRxNormReleaseFiles({ consoLines: [conso], relLines: [`${relation.join('|')}|`], satLines: [] });
  assert.equal(result.relationshipRows, 1);
  assert.equal(result.skippedRelationshipRows, 0);
  assert.equal(result.records[0].rxNormRelationships.length, 1);
  assert.equal(result.records[0].rxNormRelationships[0].attachedAt, 'RXCUI2');
  assert.equal(result.records[0].rxNormRelationships[0].relatedRxCui, '123');
  assert.equal(result.records[0].rxNormRelationships[0].relationshipId, 'RUI-1');
});


test('RxNorm CPC parser resolves real CPC AUI-to-AUI RXNREL rows through RXNCONSO', async () => {
  const { parseRxNormReleaseFiles } = await import('../tgcloud/lib/medical-knowledge/index.js');
  const makeConso = (rxcui, rxaui, tty, code, name) => {
    const fields = Array(18).fill('');
    fields[0] = rxcui;
    fields[1] = 'ENG';
    fields[2] = 'P';
    fields[6] = 'Y';
    fields[7] = rxaui;
    fields[11] = 'RXNORM';
    fields[12] = tty;
    fields[13] = code;
    fields[14] = name;
    fields[16] = 'N';
    fields[17] = '';
    return `${fields.join('|')}|`;
  };
  const consoLines = [
    makeConso('334291', '710074', 'SCD', 'C334291', 'Example 100 mg Oral Tablet'),
    makeConso('259711', '12365485', 'IN', 'C259711', 'Example ingredient')
  ];
  // Same leading/trailing empty RRF columns and AUI endpoint shape shown by the user's CPC file.
  const relationshipFields = Array(16).fill('');
  relationshipFields[1] = '710074';
  relationshipFields[2] = 'AUI';
  relationshipFields[3] = 'SY';
  relationshipFields[5] = '12365485';
  relationshipFields[6] = 'AUI';
  relationshipFields[10] = 'RXNORM';
  relationshipFields[15] = '4096'; // CPC row: blank SUPPRESS, included by CVF
  const relationship = `${relationshipFields.join('|')}|`;
  const result = parseRxNormReleaseFiles({ consoLines, relLines: [relationship], satLines: [] });

  assert.equal(result.parsedConcepts, 2);
  assert.equal(result.relationshipRows, 1);
  assert.equal(result.relationshipDiagnostics.malformedRows, 0);
  assert.equal(result.relationshipDiagnostics.auiResolvedEndpointRows, 2);
  assert.equal(result.relationshipDiagnostics.unresolvedEndpointRows, 0);
  assert.equal(result.relationshipDiagnostics.auiIndex.mappedAuis, 2);
  assert.equal(result.relationshipDiagnostics.cpcFlaggedRows, 1);
  assert.equal(result.relationshipDiagnostics.blankSuppressCpcRows, 1);
  const first = result.records.find((record) => record.externalId === 'RXCUI:334291');
  const second = result.records.find((record) => record.externalId === 'RXCUI:259711');
  assert.equal(first.rxNormRelationships[0].targetRxCui, '259711');
  assert.equal(second.rxNormRelationships[0].targetRxCui, '334291');
  assert.equal(first.rxNormRelationships[0].rxAui1, '710074');
  assert.equal(first.rxNormRelationships[0].rxAui2, '12365485');
  assert.equal(first.rxNormRelationships[0].endpointResolution1, 'resolved-via-aui');
  assert.equal('facts' in first, false);
});

test('RxNorm CPC parser distinguishes malformed rows from valid but unresolved AUI endpoints', async () => {
  const { parseRxNormReleaseFiles } = await import('../tgcloud/lib/medical-knowledge/index.js');
  const consoFields = ['123', 'ENG', 'P', '', '', '', 'Y', 'AUI-123', '', '', '', 'RXNORM', 'SCD', 'C123', 'Example drug', '0', 'N', '4096'];
  const unresolvedFields = Array(16).fill('');
  unresolvedFields[1] = 'UNKNOWN-AUI';
  unresolvedFields[2] = 'AUI';
  unresolvedFields[3] = 'SY';
  unresolvedFields[5] = 'UNKNOWN-AUI-2';
  unresolvedFields[6] = 'AUI';
  unresolvedFields[10] = 'RXNORM';
  unresolvedFields[15] = '4096';
  const malformed = 'short|row|';
  const result = parseRxNormReleaseFiles({
    consoLines: [consoFields.join('|')],
    relLines: [`${unresolvedFields.join('|')}|`, malformed],
    satLines: []
  });
  assert.equal(result.relationshipDiagnostics.totalRows, 2);
  assert.equal(result.relationshipDiagnostics.malformedRows, 1);
  assert.equal(result.relationshipDiagnostics.unresolvedEndpointRows, 1);
  assert.equal(result.relationshipRows, 0);
});

test('RxNorm CPC accepts blank SUPPRESS only for CVF=4096 and rejects explicitly suppressed rows', async () => {
  const { parseRxNormReleaseFiles } = await import('../tgcloud/lib/medical-knowledge/index.js');
  const conso = ['123', 'ENG', 'P', '', '', '', 'Y', '', '', '', '', 'RXNORM', 'IN', 'C123', 'Example ingredient', '0', 'N', '4096'].join('|');
  const makeRelation = ({ suppress = '', cvf = '4096' } = {}) => {
    const fields = Array(16).fill('');
    fields[0] = '123'; fields[3] = 'RO'; fields[4] = '456';
    fields[7] = 'has_ingredient'; fields[10] = 'RXNORM';
    fields[14] = suppress; fields[15] = cvf;
    return `${fields.join('|')}|`;
  };
  const accepted = parseRxNormReleaseFiles({ consoLines: [conso], relLines: [makeRelation()], satLines: [] });
  assert.equal(accepted.relationshipRows, 1);
  assert.equal(accepted.relationshipDiagnostics.blankSuppressCpcRows, 1);
  const suppressed = parseRxNormReleaseFiles({ consoLines: [conso], relLines: [makeRelation({ suppress: 'Y' })], satLines: [] });
  assert.equal(suppressed.relationshipRows, 0);
  assert.equal(suppressed.relationshipDiagnostics.suppressedRows, 1);
  const outsideCpc = parseRxNormReleaseFiles({ consoLines: [conso], relLines: [makeRelation({ cvf: '' })], satLines: [] });
  assert.equal(outsideCpc.relationshipRows, 0);
  assert.equal(outsideCpc.relationshipDiagnostics.missingCpcFlagRows, 1);
});

test('RxNorm CPC parser retains documented identity UI attributes without treating them as clinical facts', async () => {
  const { parseRxNormReleaseFiles } = await import('../tgcloud/lib/medical-knowledge/index.js');
  const conso = ['123', 'ENG', 'P', '', '', '', 'Y', '', '', '', '', 'RXNORM', 'SCD', 'C123', 'Example 100 MG Oral Tablet', '0', 'N', '4096'].join('|');
  const strength = Array(13).fill('');
  strength[0] = '123';
  strength[3] = 'RXAUI-1';
  strength[4] = 'AUI';
  strength[8] = 'RXN_AVAILABLE_STRENGTH';
  strength[9] = 'RXNORM';
  strength[10] = '100 MG';
  strength[11] = 'N';
  const form = Array(13).fill('');
  form[0] = '123';
  form[3] = 'RXAUI-1';
  form[4] = 'AUI';
  form[8] = 'RXTERM_FORM';
  form[9] = 'RXNORM';
  form[10] = 'Tab';
  form[11] = 'N';
  const result = parseRxNormReleaseFiles({ consoLines: [conso], relLines: [], satLines: [`${strength.join('|')}|`, `${form.join('|')}|`] });
  assert.equal(result.identityAttributeRows, 2);
  assert.deepEqual(result.records[0].identityAttributes.map((item) => item.name).sort(), ['RXN_AVAILABLE_STRENGTH', 'RXTERM_FORM']);
  assert.equal('facts' in result.records[0], false);
});

test('RxNorm import preview blocks a CPC batch whose non-empty relation file retained zero edges', () => {
  const preview = previewMedicalKnowledgeImport({
    ...rxnormBatch([{ externalId: 'RXCUI:123', displayName: 'Example', locator: 'RXNCONSO.RRF|RXCUI=123', jurisdiction: 'US' }]),
    parserCounts: { retainedRelationshipEdges: 0, skippedRelationshipRows: 100 }
  });
  assert.equal(preview.status, 'needs-correction');
  assert.equal(preview.approvedForCommit, false);
  assert.equal(preview.writesPerformed, false);
  assert.match(preview.errors.join(' '), /retained zero relationship edges/);
});

test('RxNorm importer preserves US-only identifiers and source-coded relationships as candidate metadata', () => {
  const preview = previewMedicalKnowledgeImport(rxnormBatch([{
    externalId: 'RXCUI:123', displayName: 'Example 100 mg Oral Tablet', locator: 'RXNCONSO.RRF|RXCUI=123', jurisdiction: 'US',
    productIdentifiers: [{ system: 'NDC', value: '00000-0000-00', jurisdiction: 'US' }],
    rxNormRelationships: [{ relationship: 'RO', relationshipAttribute: 'has_ingredient', targetRxCui: '456' }]
  }]));
  assert.equal(preview.status, 'ready-for-review');
  assert.deepEqual(preview.acceptedRecords[0].productIdentifiers, [{ system: 'NDC', value: '00000-0000-00', jurisdiction: 'US' }]);
  assert.equal(preview.acceptedRecords[0].rxNormRelationships.length, 1);
  assert.equal(preview.acceptedRecords[0].marketMatchStatus, 'foreign-reference-only');
  assert.equal(preview.acceptedRecords[0].clinicalStatus, 'unavailable');
});
