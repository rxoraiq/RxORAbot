import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SOURCES,
  SOURCE_USE,
  getSourceById,
  isSourceEligibleForCommercialIngestion,
  KNOWLEDGE_STATUS,
  normalizeMedicationQuery,
  validateSourceReference,
  validateMedicationRecord,
  evaluateEvidenceForClinicalUse,
  validatePriceRecord,
  searchMedicationCatalog,
  createMedicalKnowledgeEnvelope
} from '../tgcloud/lib/medical-knowledge/index.js';

const validEvidence = {
  sourceId: 'FDA-OPENFDA-SPL',
  sourceVersion: '2026-11-19',
  locator: 'SPL set ID / section 5',
  retrievedAt: '2026-12-09'
};

const verifiedFact = {
  domain: 'contraindication',
  status: KNOWLEDGE_STATUS.VERIFIED,
  jurisdiction: 'IQ',
  populationScope: 'adult',
  effectiveFrom: '2026-01-01',
  evidence: validEvidence,
  review: { status: 'approved', reviewedAt: '2026-12-01', reviewerRole: 'clinical-pharmacist' }
};

test('source registry has stable unique IDs and review dates', () => {
  const ids = SOURCES.map((source) => source.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const source of SOURCES) {
    assert.ok(source.name);
    assert.ok(source.url || source.localFile);
    assert.ok(source.useStatus);
    assert.ok(source.reviewedAt);
  }
});

test('copyright-restricted uploaded references are blocked from commercial ingestion', () => {
  for (const id of ['BNF-UPLOADED-MISMATCH', 'INJECTABLE-DRUGS-GUIDE-2011-UPLOADED', 'BPAC-NZ-ANTIBIOTIC-GUIDE-2023-UPLOADED', 'WHO-AWARE-BOOK-2022-UPLOADED']) {
    const source = getSourceById(id);
    assert.ok(source);
    assert.equal(isSourceEligibleForCommercialIngestion(source), false);
  }
});

test('only explicitly approved candidate sources pass the source gate', () => {
  assert.equal(isSourceEligibleForCommercialIngestion(getSourceById('FDA-OPENFDA-SPL')), true);
  assert.equal(isSourceEligibleForCommercialIngestion(getSourceById('NLM-RXNORM-CURRENT-PRESCRIBABLE')), true);
  assert.equal(isSourceEligibleForCommercialIngestion(getSourceById('IQ-GUDEA')), false);
  assert.equal(isSourceEligibleForCommercialIngestion(null), false);
  assert.equal(SOURCE_USE.NONCOMMERCIAL_ONLY, 'noncommercial-only');
});

test('Arabic and English search normalization is conservative', () => {
  assert.equal(normalizeMedicationQuery('  أَمْوكسيسيلّين  '), 'اموكسيسيلين');
  assert.equal(normalizeMedicationQuery('AMOXICILLIN'), 'amoxicillin');
  assert.equal(normalizeMedicationQuery(null), '');
});

test('source references require a registered ID, version, locator and retrieval date', () => {
  assert.equal(validateSourceReference(validEvidence).valid, true);
  assert.equal(validateSourceReference({ ...validEvidence, sourceId: 'UNKNOWN' }).valid, false);
  assert.equal(validateSourceReference({ sourceId: 'FDA-OPENFDA-SPL' }).valid, false);
});

test('medication record rejects clinical facts without full provenance', () => {
  const record = {
    id: 'MED-001', genericName: 'Example ingredient', names: ['Example'], ingredients: ['Example ingredient'],
    products: [], facts: [{ domain: 'dose', status: 'verified', evidence: validEvidence }]
  };
  assert.equal(validateMedicationRecord(record).valid, true);
  record.facts[0].evidence = { sourceId: 'FDA-OPENFDA-SPL' };
  assert.equal(validateMedicationRecord(record).valid, false);
});

test('evidence is not clinically eligible when source permission is unresolved', () => {
  const result = evaluateEvidenceForClinicalUse({ ...verifiedFact, evidence: { ...validEvidence, sourceId: 'IQ-GUDEA' } }, {
    jurisdictions: ['IQ'], populationScope: 'adult', asOf: '2026-12-09'
  });
  assert.equal(result.eligible, false);
  assert.equal(result.status, KNOWLEDGE_STATUS.UNAVAILABLE);
  assert.equal(result.reason, 'source_not_approved_for_commercial_ingestion');
});

test('openFDA and RxNorm may support identity or label context but are not clinical decision sources', () => {
  const result = evaluateEvidenceForClinicalUse({ ...verifiedFact, jurisdiction: 'US' }, {
    jurisdictions: ['US'], populationScope: 'adult', asOf: '2026-12-09'
  });
  assert.equal(result.eligible, false);
  assert.equal(result.reason, 'source_not_approved_for_clinical_decision_support');
});

test('evidence requires a documented clinical pharmacist review', () => {
  const result = evaluateEvidenceForClinicalUse({ ...verifiedFact, jurisdiction: 'US', review: { status: 'pending' } }, {
    jurisdictions: ['US'], populationScope: 'adult', asOf: '2026-12-09'
  });
  assert.equal(result.status, KNOWLEDGE_STATUS.NEEDS_REVIEW);
  assert.equal(result.eligible, false);
});

test('evidence cannot cross jurisdiction or population scope', () => {
  const foreign = evaluateEvidenceForClinicalUse({ ...verifiedFact, jurisdiction: 'US' }, {
    jurisdictions: ['IQ'], populationScope: 'adult', asOf: '2026-12-09'
  });
  const ageMismatch = evaluateEvidenceForClinicalUse(verifiedFact, {
    jurisdictions: ['IQ'], populationScope: 'pediatric', asOf: '2026-12-09'
  });
  assert.equal(foreign.eligible, false);
  assert.equal(ageMismatch.eligible, false);
});

test('conflicting and expired evidence never becomes verified', () => {
  for (const status of [KNOWLEDGE_STATUS.CONFLICTING, KNOWLEDGE_STATUS.EXPIRED]) {
    const result = evaluateEvidenceForClinicalUse({ ...verifiedFact, status }, {
      jurisdictions: ['IQ'], populationScope: 'adult', asOf: '2026-12-09'
    });
    assert.equal(result.eligible, false);
    assert.equal(result.status, status);
  }
});

test('price records distinguish retail from procurement award and require evidence', () => {
  const validPrice = {
    amount: 1250, currency: 'IQD', priceKind: 'procurement-award', packBasis: 'per pack of 20',
    jurisdiction: 'IQ', observedAt: '2026-12-01', evidence: {
      sourceId: 'IQ-KIMADIA-AWARD-PRICES', sourceVersion: 'published-notice-2026',
      locator: 'tender and award table row', retrievedAt: '2026-12-09'
    }
  };
  assert.equal(validatePriceRecord(validPrice).valid, true);
  assert.equal(validatePriceRecord({ ...validPrice, priceKind: 'retail-price' }).valid, false);
  assert.equal(validatePriceRecord({ ...validPrice, evidence: {} }).valid, false);
});

test('catalog search returns candidate matches only, never a clinical recommendation', () => {
  const results = searchMedicationCatalog('أموكسيسيلين', [
    { id: 'A', genericName: 'Amoxicillin', names: ['Amoxil', 'أموكسيسيلين'] }
  ]);
  assert.equal(results.status, 'candidate-match');
  assert.equal(results.matches[0].id, 'A');
  assert.equal(results.reason, 'single_candidate_requires_product_confirmation');
  assert.equal(searchMedicationCatalog('unknown', []).status, KNOWLEDGE_STATUS.UNAVAILABLE);
});

test('shared AI / OCR / dose envelope preserves provenance and forbids clinical decisions', () => {
  const envelope = createMedicalKnowledgeEnvelope({
    task: 'prescription-extraction', jurisdiction: 'IQ', medicationCandidates: [{ id: 'A' }],
    calculation: { totalMg: 10 }, facts: [{ domain: 'dose', status: 'unavailable', evidence: validEvidence }]
  });
  assert.equal(envelope.task, 'prescription-extraction');
  assert.equal(envelope.medicationCandidates[0].candidateOnly, true);
  assert.equal(envelope.safety.mayGenerateDose, false);
  assert.equal(envelope.safety.mayDeclareNoInteractionWithoutCoverage, false);
  assert.equal(envelope.calculation.clinicalDecision, false);
  assert.equal(envelope.evidence[0].sourceId, 'FDA-OPENFDA-SPL');
  assert.throws(() => createMedicalKnowledgeEnvelope({ task: 'invent-dose' }), /Unsupported/);
});

test('central source IDs resolve while legacy uploaded-source IDs remain compatible', () => {
  const who = getSourceById('WHO-AWARE-ANTIBIOTIC-BOOK-WEB-ANNEX-INFOGRAPHICS-2022-UPLOADED');
  const bnf = getSourceById('BNF-85-MARCH-SEPTEMBER-2023-UPLOADED');
  const bnfc = getSourceById('BNF-FOR-CHILDREN-2022-2023-UPLOADED');
  assert.equal(who?.id, 'WHO-AWARE-ANTIBIOTIC-BOOK-WEB-ANNEX-INFOGRAPHICS-2022-UPLOADED');
  assert.equal(who?.legacyId, 'WHO-AWARE-BOOK-2022-UPLOADED');
  assert.equal(bnf?.id, 'BNF-85-MARCH-SEPTEMBER-2023-UPLOADED');
  assert.equal(bnf?.legacyId, 'BNF-UPLOADED-MISMATCH');
  assert.equal(bnfc?.id, 'BNF-FOR-CHILDREN-2022-2023-UPLOADED');
  assert.equal(isSourceEligibleForCommercialIngestion(who), false);
  assert.equal(isSourceEligibleForCommercialIngestion(bnf), false);
  assert.equal(isSourceEligibleForCommercialIngestion(bnfc), false);
  assert.equal(getSourceById('WHO-AWARE-BOOK-2022-UPLOADED')?.id, 'WHO-AWARE-BOOK-2022-UPLOADED');
  assert.equal(getSourceById('BNF-UPLOADED-MISMATCH')?.id, 'BNF-UPLOADED-MISMATCH');
});
