import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeDailyMedSplResult,
  normalizeDailyMedSplResponse
} from '../tgcloud/lib/medical-knowledge/adapters/dailymed-spl.js';
import {
  normalizePubChemCompoundResult,
  normalizePubChemPropertyResponse
} from '../tgcloud/lib/medical-knowledge/adapters/pubchem-compound.js';

test('DailyMed v2 object response maps only SPL metadata and preserves US scope', () => {
  const result = normalizeDailyMedSplResponse({
    metadata: { db_published_date: 'Dec 10, 2026 09:00:00PM EST', current_page: '1', total_pages: '1' },
    data: [{
      setid: 'fdbfe194-b845-42c5-bb87-a48118bc72e7',
      spl_version: '25',
      published_date: 'Nov 01, 2013',
      title: 'ZOCOR (SIMVASTATIN) TABLET, FILM COATED [EXAMPLE MANUFACTURER]'
    }]
  });
  assert.equal(result.normalized, 1);
  assert.equal(result.records[0].jurisdiction, 'US');
  assert.equal(result.records[0].splVersion, '25');
  assert.equal(result.records[0].labelTextImported, false);
  assert.equal(result.records[0].clinicalStatus, 'unavailable');
  assert.equal(result.records[0].candidateOnly, true);
  assert.equal(result.approvedForClinicalUse, false);
  assert.equal('genericName' in result.records[0], false);
  assert.equal('dose' in result.records[0], false);
});

test('DailyMed legacy COLUMNS/DATA table is normalized without guessing fields', () => {
  const result = normalizeDailyMedSplResponse({
    COLUMNS: ['SETID', 'TITLE', 'SPL_VERSION', 'PUBLISHED_DATE'],
    DATA: [[
      '5bc62cef-1c78-4ddb-bdde-0574e5218f63',
      'SANCTURA XR (TROSPIUM CHLORIDE) CAPSULE, EXTENDED RELEASE [EXAMPLE]',
      6,
      'October 11, 2011'
    ]]
  });
  assert.equal(result.records.length, 1);
  assert.equal(result.records[0].splVersion, '6');
  assert.equal(result.records[0].labelStatus, 'unknown-until-status-header-is-checked');
});

test('DailyMed rejects malformed identifiers, missing titles, and duplicate versions', () => {
  assert.equal(normalizeDailyMedSplResult({ setid: 'not-a-uuid', title: 'x', spl_version: 1 }), null);
  assert.equal(normalizeDailyMedSplResult({ setid: 'fdbfe194-b845-42c5-bb87-a48118bc72e7', spl_version: 1 }), null);
  const row = { setid: 'fdbfe194-b845-42c5-bb87-a48118bc72e7', spl_version: 1, title: 'LABEL' };
  const result = normalizeDailyMedSplResponse({ data: [row, row] });
  assert.equal(result.received, 2);
  assert.equal(result.normalized, 1);
  assert.equal(result.skipped, 1);
});

test('DailyMed rejects unsupported payload shapes', () => {
  assert.throws(() => normalizeDailyMedSplResponse([]), /object/);
  assert.throws(() => normalizeDailyMedSplResponse({ results: [] }), /data\[\]/);
});

test('PubChem normalizes chemical identifiers but never drug or clinical claims', () => {
  const record = normalizePubChemCompoundResult({
    CID: 2244,
    IUPACName: '2-acetyloxybenzoic acid',
    MolecularFormula: 'C9H8O4',
    MolecularWeight: 180.16,
    InChIKey: 'BSYNRYMUTXBXSQ-UHFFFAOYSA-N'
  });
  assert.equal(record.externalId, 'PUBCHEM-CID:2244');
  assert.equal(record.chemicalIdentifiers.MolecularFormula, 'C9H8O4');
  assert.equal(record.catalogImportAllowed, false);
  assert.equal(record.contributorProvenanceRequired, true);
  assert.equal(record.clinicalStatus, 'unavailable');
  assert.equal('genericName' in record, false);
  assert.equal('indications' in record, false);
  assert.equal('interactions' in record, false);
});

test('PubChem response validates shape and removes duplicate CIDs', () => {
  const row = { CID: 2244, MolecularFormula: 'C9H8O4' };
  const result = normalizePubChemPropertyResponse({ PropertyTable: { Properties: [row, row, { CID: 0, MolecularFormula: 'x' }] } });
  assert.equal(result.received, 3);
  assert.equal(result.normalized, 1);
  assert.equal(result.skipped, 2);
  assert.equal(result.catalogImportAllowed, false);
  assert.throws(() => normalizePubChemPropertyResponse({}), /Properties/);
});

test('PubChem rejects unsafe or empty compound identifiers', () => {
  assert.equal(normalizePubChemCompoundResult({ CID: -1, MolecularFormula: 'H2O' }), null);
  assert.equal(normalizePubChemCompoundResult({ CID: 1 }), null);
  assert.equal(normalizePubChemCompoundResult(null), null);
});
