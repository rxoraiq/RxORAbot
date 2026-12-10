import { createHash } from 'node:crypto';

export const SOURCE_COVERAGE_VERSION = '1.1.0';

// SHA-256 values are pinned to the five source records in the central
// RxORA-Medical-Sources phase-3.10.1 manifest. Update them only with a reviewed
// central source release and the matching local PDF.
const SOURCE_PROFILES = Object.freeze({
  'BPAC-NZ-ANTIBIOTIC-GUIDE-2023-UPLOADED': Object.freeze({
    sourceId: 'BPAC-NZ-ANTIBIOTIC-GUIDE-2023-UPLOADED',
    fileName: 'Updated Antibiotic Guidelines.pdf',
    expectedPages: 43,
    expectedSourceSha256: 'f6104e33b8e6919b9a4a27f7d95c2a3b3809aa416dfc7a2ac2e174de2746d8a8',
    publicationDate: 'May 2024; version 2024-3.5 (copyright notice ©2023)',
    jurisdiction: 'NZ',
    sourceType: 'primary-care-antibiotic-guideline',
    rightsStatus: 'copyright-restricted',
    provenanceStatus: 'verified-source-identity',
    useBoundary: 'Metadata and topic/field discovery only until written reuse permission is confirmed; do not present NZ regimens as Iraqi guidance.',
    categories: Object.freeze({
      respiratory: /respiratory|pneumonia|bronchitis|sinusitis|pharyngitis|tonsillitis|otitis|cough/i,
      eye: /conjunctivitis|eye infection|ocular/i,
      dental: /dental|tooth|oral infection|abscess/i,
      skin: /skin|cellulitis|impetigo|wound|erysipelas/i,
      gastrointestinal: /gastrointestinal|diarrh|gastroenteritis|campylobacter|enteric fever/i,
      genitourinary: /genitourinary|urinary|cystitis|pyelonephritis|chlamydia|gonorrh|prostatitis/i,
      centralNervousSystem: /meningitis|meningococcal|central nervous system/i,
      stewardship: /antimicrobial stewardship|resistance|first.line|broad.spectrum|antibiotic use/i
    }),
    fields: Object.freeze({
      indication: /infection|suspected|diagnos|condition/i,
      firstLineOrAlternative: /first.line|alternative|second.line|choice of antibiotic/i,
      doseAndFrequency: /dose|dosage|mg\s*\/|once daily|twice daily|three times daily/i,
      route: /oral|intravenous|intramuscular|topical|route/i,
      duration: /duration|days?\b|course of/i,
      population: /child|children|paediatric|pediatric|adult|pregnan|renal impairment/i,
      resistanceAndStewardship: /resistance|stewardship|susceptib|broad.spectrum/i,
      cautions: /contraindicat|caution|allerg|adverse|review if/i
    })
  }),
  'INJECTABLE-DRUGS-GUIDE-2011-UPLOADED': Object.freeze({
    sourceId: 'INJECTABLE-DRUGS-GUIDE-2011-UPLOADED',
    fileName: 'Injectable drugs guide (1).pdf',
    expectedPages: 928,
    expectedSourceSha256: 'a1daa7a556d9f6ae04765266d9392c20f99f72d8d4695338caf4cc54353e47bc',
    publicationDate: '2011',
    jurisdiction: 'UK',
    sourceType: 'injectable-medicines-reference',
    rightsStatus: 'all-rights-reserved-prior-written-permission-required',
    provenanceStatus: 'verified-source-identity-historical-edition',
    useBoundary: 'Metadata and topic discovery only. No monograph, preparation, compatibility or stability data may be imported without prior written permission; 2011 edition is not current authority.',
    categories: Object.freeze({
      drugMonograph: /administration|preparation|reconstitution|dilution|injection|infusion/i,
      compatibility: /compatib|incompatible|Y.site|Y site|co.administration/i,
      stability: /stability|expiry|use immediately|hours? after preparation|storage/i,
      vascularAccess: /central venous|peripheral venous|catheter|line/i,
      monitoring: /monitor|serum concentration|therapeutic drug monitoring|blood pressure|ECG/i,
      adverseEffects: /adverse effect|side effect|hypersensitiv|anaphyl/i
    }),
    fields: Object.freeze({
      medicineIdentity: /generic name|brand name|injection|infusion|strength|presentation/i,
      reconstitution: /reconstitut|reconstituting|reconstituted/i,
      dilution: /dilut|diluent|final concentration/i,
      administration: /administration|administer|infusion rate|injection rate/i,
      compatibility: /compatib|incompatible|Y.site|Y site/i,
      stability: /stability|stable|discard|expiry|use immediately/i,
      storage: /store|storage|refrigerat|room temperature|protect from light/i,
      monitoring: /monitor|serum concentration|therapeutic drug monitoring/i,
      warnings: /warning|caution|contraindicat|extravasation|irritant|vesicant/i
    })
  }),
  'WHO-AWARE-ANTIBIOTIC-BOOK-WEB-ANNEX-INFOGRAPHICS-2022-UPLOADED': Object.freeze({
    sourceId: 'WHO-AWARE-ANTIBIOTIC-BOOK-WEB-ANNEX-INFOGRAPHICS-2022-UPLOADED',
    fileName: 'The WHO Antibiotics Book 2022.pdf',
    expectedPages: 160,
    expectedSourceSha256: '1859db03f08e20c64903102b37e226d22c3883841a340127309b4ad790891c35',
    publicationDate: '2022 Web Annex: Infographics',
    documentIdentifier: 'WHO/MHP/HPS/EML/2022.02',
    jurisdiction: 'WHO/global',
    sourceType: 'WHO-AWaRe-web-annex-infographics',
    rightsStatus: 'cc-by-nc-sa-3.0-igo',
    provenanceStatus: 'verified-web-annex-not-complete-book',
    useBoundary: 'CC BY-NC-SA 3.0 IGO applies: attribution and ShareAlike for permitted non-commercial reuse/adaptation; commercial reuse requires permission. Third-party material may have separate rights. This is the web annex, not the complete book.',
    categories: Object.freeze({
      primaryHealthCare: /primary health care|bronchitis|acute otitis media|pharyngitis|acute sinusitis/i,
      oralAndDental: /oral and dental|dental infection/i,
      eyeInfections: /conjunctivitis|endophthalmitis|keratitis|periorbital cellulitis|trachoma/i,
      respiratory: /community.acquired pneumonia|copd|exacerbation|respiratory/i,
      gastrointestinal: /diarrh|gastroenteritis|enteric fever|typhoid/i,
      skinAndSoftTissue: /impetigo|erysipelas|cellulitis|skin and soft tissue|burn wound/i,
      urinaryAndGenital: /urinary|urinary tract|cystitis|pyelonephritis|genital/i,
      severeAndInvasive: /sepsis|bacteraemia|bacteremia|meningitis|osteomyelitis/i,
      stewardship: /access|watch|reserve|AWaRe|stewardship|antimicrobial resistance/i
    }),
    fields: Object.freeze({
      infectionAndSyndrome: /infection|syndrome|pneumonia|cellulitis|meningitis/i,
      antibioticChoice: /antibiotic|amoxicillin|cef|azithromycin|metronidazole|ciprofloxacin/i,
      doseAndFrequency: /dose|dosage|mg\s*\/|mg\/kg|once daily|twice daily/i,
      route: /oral|intravenous|intramuscular|route/i,
      duration: /duration|days?\b/i,
      population: /adult|child|children|neonate|newborn|pregnan/i,
      AWaReCategory: /access|watch|reserve|AWaRe/i,
      referralOrSeverity: /severe|refer|hospital|admission|danger sign/i
    })
  }),
  'BNF-85-MARCH-SEPTEMBER-2023-UPLOADED': Object.freeze({
    sourceId: 'BNF-85-MARCH-SEPTEMBER-2023-UPLOADED',
    fileName: 'ALGrawany BNF-89th March-september  2025.pdf',
    expectedPages: 1906,
    expectedSourceSha256: 'f695b3c5ec8bc55ef2c32a70951538f499bcceb7c05db23c3005515069a7a49f',
    publicationDate: 'March–September 2023',
    edition: 'BNF 85',
    jurisdiction: 'UK',
    sourceType: 'proprietary-formulary-bnf-85',
    rightsStatus: 'all-rights-reserved-prior-written-permission-required',
    provenanceStatus: 'quarantined-provenance-conflict',
    useBoundary: 'Filename claims BNF 89 / 2025, but internal imprint identifies BNF 85 / 2023. Keep quarantined; no monograph or dose data may be imported. Commercial BNF data licensing and provenance review are required.',
    categories: Object.freeze({
      monograph: /indications and dose|dose and route|contra.indications|cautions|side.effects|interactions/i,
      antimicrobial: /antibacterial|antibiotic|antifungal|antiviral|antimicrobial/i,
      cardiovascular: /cardiovascular|hypertension|heart failure|arrhythmia|anticoagulant/i,
      endocrine: /diabetes|insulin|thyroid|adrenal|endocrine/i,
      nervousSystem: /epilepsy|neuropathic|parkinson|depression|psychosis|nervous system/i,
      respiratory: /asthma|copd|respiratory/i,
      gastrointestinal: /gastrointestinal|ulcer|reflux|inflammatory bowel/i,
      renalAndUrology: /renal|kidney|urinary|urology/i,
      pregnancyAndChildren: /pregnancy|breast.feeding|children|paediatric|pediatric|neonate/i
    }),
    fields: Object.freeze({
      indication: /indication|indications and dose|licensed indication/i,
      dosage: /dose|dosage|initial dose|maintenance dose|maximum dose/i,
      route: /route|oral|intravenous|intramuscular|topical/i,
      contraindications: /contra[- ]?indication/i,
      cautions: /caution|precaution|avoid/i,
      interactions: /interaction|interacts with/i,
      adverseEffects: /side.effect|adverse effect/i,
      monitoring: /monitor|monitoring|serum concentration|blood test/i,
      specialPopulations: /pregnancy|breast.feeding|children|elderly|renal impairment|hepatic impairment/i,
      preparation: /reconstitution|dilution|administration|infusion/i
    })
  }),
  'BNF-FOR-CHILDREN-2022-2023-UPLOADED': Object.freeze({
    sourceId: 'BNF-FOR-CHILDREN-2022-2023-UPLOADED',
    fileName: 'BNF for children 2022-2023 (1).pdf',
    expectedPages: 1315,
    expectedSourceSha256: '410c624773921538f272d5203190e3034d3ada11c3afc32cc55e526e92f6593b',
    publicationDate: 'September 2022–2023',
    jurisdiction: 'UK',
    sourceType: 'proprietary-paediatric-formulary',
    rightsStatus: 'all-rights-reserved-prior-written-permission-required',
    provenanceStatus: 'verified-source-identity-historical-edition',
    useBoundary: 'Metadata and topic/field discovery only. No paediatric monographs, treatment tables or dosing regimens may be copied or commercially redistributed without prior written permission and appropriate licensing. This is UK reference material, not an Iraqi national guideline.',
    categories: Object.freeze({
      paediatricFormulary: /children|childhood|paediatric|pediatric|neonate|newborn|infant|adolescent/i,
      neonatalCare: /neonat|newborn|premature|preterm/i,
      infections: /infection|antibiotic|antibacterial|antiviral|antifungal/i,
      cardiovascular: /cardiovascular|heart failure|arrhythmia|hypertension/i,
      respiratory: /asthma|respiratory|bronchiolitis|croup/i,
      gastrointestinal: /gastrointestinal|reflux|constipation|diarrh|vomiting/i,
      neurology: /epilepsy|seizure|neurological|neurology/i,
      endocrine: /diabetes|insulin|thyroid|endocrine/i,
      dermatology: /eczema|dermatitis|skin|dermatology/i,
      emergencyCare: /emergency|resuscitation|anaphylaxis|status epilepticus/i
    }),
    fields: Object.freeze({
      paediatricIndication: /indication|indications|treatment of|for the management of/i,
      paediatricDosage: /dose|dosage|mg\s*\/|microgram|micrograms|mg\/kg|microgram\/kg/i,
      ageAndWeightBand: /neonate|newborn|infant|child|children|age|weight|kg/i,
      route: /oral|intravenous|intramuscular|rectal|topical|inhaled|route/i,
      contraindications: /contra[- ]?indication|must not be given/i,
      cautions: /caution|precaution|warning/i,
      interactions: /interaction|interacts with/i,
      adverseEffects: /side.effect|adverse effect/i,
      monitoring: /monitor|monitoring|serum concentration|blood test/i,
      formulationAndPreparation: /formulation|preparation|reconstitution|dilution|oral suspension/i
    })
  })
});

// Backward-compatible IDs used by the earlier Telegram V2 source registry.
export const SOURCE_COVERAGE_ID_ALIASES = Object.freeze({
  'WHO-AWARE-BOOK-2022-UPLOADED': 'WHO-AWARE-ANTIBIOTIC-BOOK-WEB-ANNEX-INFOGRAPHICS-2022-UPLOADED',
  'BNF-UPLOADED-MISMATCH': 'BNF-85-MARCH-SEPTEMBER-2023-UPLOADED'
});

// Keep legacy direct lookups working for existing consumers/tests while all
// newly generated coverage manifests use central canonical source IDs.
export const UPLOADED_SOURCE_PROFILES = Object.freeze({
  ...SOURCE_PROFILES,
  'WHO-AWARE-BOOK-2022-UPLOADED': SOURCE_PROFILES['WHO-AWARE-ANTIBIOTIC-BOOK-WEB-ANNEX-INFOGRAPHICS-2022-UPLOADED'],
  'BNF-UPLOADED-MISMATCH': SOURCE_PROFILES['BNF-85-MARCH-SEPTEMBER-2023-UPLOADED']
});

function resolveProfile(sourceId) {
  const canonicalId = SOURCE_COVERAGE_ID_ALIASES[sourceId] ?? sourceId;
  const profile = SOURCE_PROFILES[canonicalId];
  if (!profile) throw new Error(`Unknown uploaded source: ${sourceId}`);
  return { canonicalId, profile };
}

const sha256 = (value) => createHash('sha256').update(value).digest('hex');

export function classifyUploadedSourcePage(sourceId, pageText) {
  const { canonicalId, profile } = resolveProfile(sourceId);
  if (typeof pageText !== 'string') throw new TypeError('pageText must be a string');
  const topics = Object.entries(profile.categories)
    .filter(([, pattern]) => pattern.test(pageText))
    .map(([name]) => name);
  const fieldSignals = Object.entries(profile.fields)
    .filter(([, pattern]) => pattern.test(pageText))
    .map(([name]) => name);
  const normalized = pageText.replace(/\s+/g, ' ').trim();
  return Object.freeze({
    sourceId: canonicalId,
    pageTextSha256: sha256(normalized),
    characterCount: normalized.length,
    wordCount: normalized ? normalized.split(' ').length : 0,
    topicTags: topics,
    fieldSignals,
    contentStored: false,
    rawTextRetained: false,
    clinicalUseEligible: false,
    catalogueImportAllowed: false
  });
}

export function createUploadedSourceCoverageManifest({ sourceId, sourceFileSha256, pages, actualPageCount }) {
  const { canonicalId, profile } = resolveProfile(sourceId);
  if (!Array.isArray(pages) || pages.length === 0) throw new Error('pages must be a non-empty array');
  if (!Number.isInteger(actualPageCount) || actualPageCount < 1) throw new Error('actualPageCount must be a positive integer');
  if (pages.length !== actualPageCount) throw new Error('Extracted page count does not match PDF page count');
  if (actualPageCount !== profile.expectedPages) {
    throw new Error(`Expected ${profile.expectedPages} pages for ${canonicalId}, received ${actualPageCount}`);
  }
  if (!/^[a-f0-9]{64}$/i.test(sourceFileSha256 || '')) throw new Error('sourceFileSha256 must be a SHA-256 hex digest');
  if (sourceFileSha256.toLowerCase() !== profile.expectedSourceSha256) {
    throw new Error(`Source PDF SHA-256 does not match central manifest for ${canonicalId}`);
  }
  const pageRecords = pages.map((pageText, index) => ({
    pageNumber: index + 1,
    ...classifyUploadedSourcePage(canonicalId, pageText)
  }));
  const topicCounts = {};
  const fieldSignalCounts = {};
  for (const page of pageRecords) {
    for (const tag of page.topicTags) topicCounts[tag] = (topicCounts[tag] ?? 0) + 1;
    for (const field of page.fieldSignals) fieldSignalCounts[field] = (fieldSignalCounts[field] ?? 0) + 1;
  }
  return Object.freeze({
    schemaVersion: SOURCE_COVERAGE_VERSION,
    sourceId: canonicalId,
    sourceFileName: profile.fileName,
    sourceFileSha256: sourceFileSha256.toLowerCase(),
    sourceType: profile.sourceType,
    publicationDate: profile.publicationDate,
    jurisdiction: profile.jurisdiction,
    rightsStatus: profile.rightsStatus,
    provenanceStatus: profile.provenanceStatus,
    useBoundary: profile.useBoundary,
    expectedPageCount: profile.expectedPages,
    actualPageCount,
    pageCoverageComplete: actualPageCount === profile.expectedPages,
    indexedPageCount: pageRecords.length,
    totalWordsIndexed: pageRecords.reduce((sum, page) => sum + page.wordCount, 0),
    topicCounts,
    fieldSignalCounts,
    pages: pageRecords,
    contentStored: false,
    rawTextRetained: false,
    clinicalUseEligible: false,
    catalogueImportAllowed: false,
    requiresHumanReview: true
  });
}
