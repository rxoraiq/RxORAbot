/**
 * RxORA Medical Knowledge source registry.
 * This file stores source metadata and permission gates only. It intentionally
 * contains no copied proprietary monographs, dosing tables, or injectable instructions.
 */
export const SOURCE_REGISTRY_VERSION = '1.1.0';
export const REGISTRY_REVIEWED_AT = '2026-12-10';

export const SOURCE_USE = Object.freeze({
  PUBLIC_DOMAIN_CC0: 'public-domain-cc0',
  ATTRIBUTION_REQUIRED: 'attribution-required',
  COMMERCIAL_PERMISSION_REQUIRED: 'commercial-permission-required',
  NONCOMMERCIAL_ONLY: 'noncommercial-only',
  TERMS_REVIEW_REQUIRED: 'terms-review-required',
  METADATA_ONLY: 'metadata-only'
});

export const SOURCES = Object.freeze([
  {
    id: 'IQ-GUDEA',
    name: 'Iraq National Drug System (GUDEA)',
    publisher: 'Iraqi Ministry of Health / State system',
    url: 'https://gudea.gov.iq/',
    jurisdiction: ['IQ'],
    contentDomains: ['product-identity', 'official-retail-price', 'manufacturer', 'batch', 'expiry', 'quality-alerts'],
    sourceKind: 'official-national-product-verification',
    useStatus: SOURCE_USE.TERMS_REVIEW_REQUIRED,
    ingestionStatus: 'manual-access-only',
    automatedAccess: 'not-documented',
    commercialReuse: 'requires written confirmation for API, bulk retrieval, caching, and redistribution',
    limitations: [
      'Public-facing verification is based on product QR / search.',
      'The official government service states that not all medicines have been entered yet.',
      'Do not infer that a missing product is unregistered or unsafe.',
      'Do not scrape or automate bulk access until the operator confirms permission and interface terms.'
    ],
    reviewedAt: REGISTRY_REVIEWED_AT
  },
  {
    id: 'IQ-KIMADIA-AWARD-PRICES',
    name: 'KIMADIA Awarding Prices for Medicines',
    publisher: 'The State Company for Drug Industries and Medical Appliances (KIMADIA)',
    url: 'https://kimadia.gov.iq/en/category/medicines/awarding-prices-for-medicines/',
    jurisdiction: ['IQ'],
    contentDomains: ['procurement-award-price', 'supplier', 'tender-period'],
    sourceKind: 'official-procurement-notices',
    useStatus: SOURCE_USE.TERMS_REVIEW_REQUIRED,
    ingestionStatus: 'public-pages-manual-review',
    automatedAccess: 'not-documented',
    commercialReuse: 'confirm website terms and written permission before bulk ingestion',
    limitations: [
      'Awarded procurement prices are not automatically retail prices paid by patients.',
      'Preserve tender number, award window, pack / unit basis, currency, and publication date.',
      'Never mix an award price with GUDEA official patient price or observed pharmacy price.'
    ],
    reviewedAt: REGISTRY_REVIEWED_AT
  },
  {
    id: 'IQ-INAG-2020',
    name: 'Iraqi National Antimicrobial Guidelines (INAG), First Edition',
    publisher: 'Iraqi Ministry of Health - Clinical Pharmacy Section / Therapeutics Department / Consultant Committees (public copy hosted by Iraqi Pharmacists Syndicate)',
    url: 'https://www.iraqipharm.com/wp-content/uploads/2020/06/INAG-After-Protect.pdf',
    jurisdiction: ['IQ'],
    publicationDate: '2020',
    contentDomains: ['antibiotic-guideline-reference', 'antimicrobial-stewardship'],
    sourceKind: 'national-antimicrobial-guideline',
    useStatus: SOURCE_USE.TERMS_REVIEW_REQUIRED,
    ingestionStatus: 'manual-review-and-currency-confirmation',
    commercialReuse: 'confirm the current official version, copyright holder and commercial reuse permission before importing any dosing or regimen content',
    limitations: [
      'First edition from 2020; a current replacement or update was not verified in the reviewed public sources.',
      'Must be checked against current Iraqi MOH circulars, institutional protocols, local antibiograms and later updates.',
      'No antimicrobial dose or regimen is copied into the initial catalogue.'
    ],
    reviewedAt: REGISTRY_REVIEWED_AT
  },
  {
    id: 'IQ-AMR-NAP-2026-2030',
    name: 'Iraq National Action Plan on AMR 2026-2030 - development record',
    publisher: 'Iraqi Ministry of Health with WHO Iraq and multisectoral partners',
    url: 'https://www.who.int/about/accountability/results/who-results-report-2024-2025-eob/country-profile/2025/iraq',
    jurisdiction: ['IQ'],
    publicationDate: '2025-06 (plan finalisation announcement) / 2026-2030 (plan period)',
    contentDomains: ['antimicrobial-stewardship-policy', 'surveillance-policy'],
    sourceKind: 'national-policy-context',
    useStatus: SOURCE_USE.TERMS_REVIEW_REQUIRED,
    ingestionStatus: 'metadata-and-policy-context-only',
    commercialReuse: 'confirm publication rights before importing or reproducing plan content',
    limitations: [
      'Policy context only; not a drug monograph or patient-level antibiotic treatment guideline.',
      'Obtain the approved full NAP and current implementation documents from the Iraqi MOH before using operational details.'
    ],
    reviewedAt: REGISTRY_REVIEWED_AT
  },
  {
    id: 'IQ-EDL-2023',
    name: 'Iraq Essential Drugs List 2023 (English)',
    publisher: 'Iraq national list hosted by WHO',
    url: 'https://www.who.int/publications/m/item/iraq--essential-drugs-list-2023-%28english%29',
    jurisdiction: ['IQ'],
    publicationDate: '2023',
    contentDomains: ['national-essential-medicines'],
    sourceKind: 'national-essential-medicines-list',
    useStatus: SOURCE_USE.TERMS_REVIEW_REQUIRED,
    ingestionStatus: 'metadata-only-until-reuse-terms-confirmed',
    automatedAccess: 'download-link-public; reuse terms need confirmation',
    commercialReuse: 'not presumed; obtain permission or written reuse clarification before embedding the list',
    limitations: [
      'Essential-list inclusion is not a monograph, indication, dose, interaction check, or proof of current market availability.',
      'Confirm this is the current applicable Iraqi list before production use.'
    ],
    reviewedAt: REGISTRY_REVIEWED_AT
  },
  {
    id: 'IQ-MOH-PHARM-COUNTRY-PROFILE-2020',
    name: 'Iraq Pharmaceutical Country Profile 2020',
    publisher: 'Iraqi Ministry of Health with WHO',
    url: 'https://moh.gov.iq/upload/1375.pdf',
    jurisdiction: ['IQ'],
    publicationDate: '2020-09',
    contentDomains: ['regulatory-context', 'pharmaceutical-system-context'],
    sourceKind: 'government-who-country-profile',
    useStatus: SOURCE_USE.NONCOMMERCIAL_ONLY,
    ingestionStatus: 'metadata-and-review-notes-only',
    commercialReuse: 'document states it may not be sold or used in conjunction with commercial purposes or for profit',
    limitations: [
      'Historical 2020 profile; regulator structures and responsibilities must be reconfirmed with current Iraqi authorities.',
      'Do not embed its text or tables in a commercial product without separate permission.'
    ],
    reviewedAt: REGISTRY_REVIEWED_AT
  },
  {
    id: 'WHO-AWARE-2025',
    name: 'WHO AWaRe Classification of Antibiotics 2025',
    publisher: 'World Health Organization',
    url: 'https://www.who.int/publications/i/item/B09489',
    jurisdiction: ['GLOBAL'],
    publicationDate: '2025-09-05',
    contentDomains: ['antibiotic-stewardship-classification'],
    sourceKind: 'international-stewardship-classification',
    useStatus: SOURCE_USE.TERMS_REVIEW_REQUIRED,
    ingestionStatus: 'metadata-only-pending-terms-review',
    automatedAccess: 'download link available; data reuse terms to be confirmed',
    commercialReuse: 'verify publication-specific licence before copying or redistributing structured classification data',
    limitations: [
      'AWaRe is a stewardship classification and monitoring tool, not a local empirical-treatment guideline.',
      'Must be mapped to current Iraqi national policy and local formulary before use in user-facing decision support.'
    ],
    reviewedAt: REGISTRY_REVIEWED_AT
  },
  {
    id: 'WHO-AWARE-BOOK-2022-UPLOADED',
    name: 'The WHO AWaRe Antibiotic Book 2022 - uploaded web annex / infographics',
    publisher: 'World Health Organization',
    localFile: 'The WHO Antibiotics Book 2022.pdf',
    publicationDate: '2022',
    contentDomains: ['antibiotic-guidance-reference'],
    sourceKind: 'uploaded-publication',
    useStatus: SOURCE_USE.NONCOMMERCIAL_ONLY,
    ingestionStatus: 'excluded-from-commercial-content-ingestion',
    commercialReuse: 'uploaded annex states CC BY-NC-SA 3.0 IGO; commercial use requires permission; attribution and share-alike conditions apply to permitted adaptations',
    limitations: [
      'The uploaded file is a Web Annex / Infographics, not the complete antibiotic book.',
      'WHO states the book is being updated to reflect subsequent guidelines; the 2022 book must not be treated as the sole current clinical authority.',
      'Do not remove source attribution or licence information.'
    ],
    reviewedAt: REGISTRY_REVIEWED_AT
  },
  {
    id: 'BPAC-NZ-ANTIBIOTIC-GUIDE-2023-UPLOADED',
    name: 'bpacnz Primary Care Antibiotic Guide 2024-3.5 - uploaded',
    publisher: 'bpacnz',
    localFile: 'Updated Antibiotic Guidelines.pdf',
    publicationDate: 'May 2024; version 2024-3.5 (copyright notice ©2023)',
    jurisdiction: ['NZ'],
    contentDomains: ['antibiotic-guidance-reference'],
    sourceKind: 'uploaded-copyrighted-guideline',
    useStatus: SOURCE_USE.COMMERCIAL_PERMISSION_REQUIRED,
    ingestionStatus: 'excluded-from-content-ingestion',
    commercialReuse: 'document states bpacnz owns copyright and reproduction is limited by its website terms; obtain permission for reuse',
    limitations: [
      'The document states that it is specifically designed for New Zealand and no other country.',
      'Local resistance patterns and NZ funding / formulary conditions make its regimens unsuitable as Iraqi prescribing rules.',
      'It may inform source-review questions only; do not copy its treatment tables into RxORA.'
    ],
    reviewedAt: REGISTRY_REVIEWED_AT
  },
  {
    id: 'INJECTABLE-DRUGS-GUIDE-2011-UPLOADED',
    name: 'Injectable Drugs Guide (2011) - uploaded',
    publisher: 'Pharmaceutical Press / Royal Pharmaceutical Society',
    localFile: 'Injectable drugs guide (1).pdf',
    publicationDate: '2011',
    contentDomains: ['injectable-reference-topics'],
    sourceKind: 'uploaded-copyrighted-reference',
    useStatus: SOURCE_USE.COMMERCIAL_PERMISSION_REQUIRED,
    ingestionStatus: 'excluded-from-content-ingestion',
    commercialReuse: 'document states all rights reserved and reproduction requires prior written permission',
    limitations: [
      'Publication date is 2011 and is not sufficient as a current source for compatibility, stability, reconstitution, or administration.',
      'Use only to identify review domains; obtain a current authorised source for any clinical fact.'
    ],
    reviewedAt: REGISTRY_REVIEWED_AT
  },
  {
    id: 'BNF-UPLOADED-MISMATCH',
    name: 'Uploaded file labelled BNF 89 March-September 2025 - identity conflict',
    publisher: 'BMJ / Pharmaceutical Press',
    localFile: 'ALGrawany BNF-89th March-september  2025.pdf',
    claimedEdition: 'BNF 89 March-September 2025 (cover)',
    internalEvidence: 'inside imprint identifies BNF 85, ISBNs for BNF 85, and 2023 copyright notice',
    contentDomains: ['drug-monographs-reference'],
    sourceKind: 'uploaded-proprietary-reference-with-edition-mismatch',
    useStatus: SOURCE_USE.COMMERCIAL_PERMISSION_REQUIRED,
    ingestionStatus: 'quarantined-do-not-ingest',
    commercialReuse: 'inside imprint says all rights reserved and no reproduction without prior written permission; BNF data licensing required for commercial integration',
    limitations: [
      'The filename and cover conflict with internal edition / copyright evidence.',
      'Do not use as a verified BNF 89 dataset or copy any monographs.',
      'Resolve provenance and obtain a legitimate current commercial data licence before any integration.'
    ],
    reviewedAt: REGISTRY_REVIEWED_AT
  },
  {
    id: 'BNF-FOR-CHILDREN-2022-2023-UPLOADED',
    name: 'BNF for Children (BNFC) 2022–2023 - uploaded',
    publisher: 'BMJ Group / Pharmaceutical Press (Royal Pharmaceutical Society of Great Britain) / RCPCH Publications Ltd',
    localFile: 'BNF for children 2022-2023 (1).pdf',
    publicationDate: 'September 2022–2023',
    jurisdiction: ['UK'],
    contentDomains: ['paediatric-drug-monographs-reference', 'paediatric-dosage-reference-topics'],
    sourceKind: 'uploaded-proprietary-paediatric-formulary',
    useStatus: SOURCE_USE.COMMERCIAL_PERMISSION_REQUIRED,
    ingestionStatus: 'excluded-from-content-ingestion',
    commercialReuse: 'all rights reserved; prior written permission and appropriate licensing are required before reproduction or commercial inclusion',
    limitations: [
      'The uploaded edition identifies itself as BNF for Children, September 2022–2023, with 2022 copyright.',
      'Do not reproduce paediatric monographs, treatment tables or dosing regimens without the required permission and licence.',
      'UK formulary material is not, by itself, an Iraqi national guideline; local applicability and clinical review are required.'
    ],
    reviewedAt: REGISTRY_REVIEWED_AT
  },
  {
    id: 'FDA-OPENFDA-SPL',
    name: 'openFDA Structured Product Labeling (SPL)',
    publisher: 'U.S. Food and Drug Administration',
    url: 'https://open.fda.gov/data/spl/',
    jurisdiction: ['US'],
    contentDomains: ['product-labeling', 'label-sections', 'warnings', 'contraindications', 'adverse-reactions'],
    sourceKind: 'government-open-data',
    useStatus: SOURCE_USE.PUBLIC_DOMAIN_CC0,
    ingestionStatus: 'candidate-adapter-after-validation',
    updateFrequency: 'weekly',
    commercialReuse: 'provider page states Public Domain and CC0; preserve provenance and FDA disclaimers',
    clinicalUseEligible: false,
    allowedFunctions: ['product-label-metadata', 'label-section-evidence', 'recall-and-labelling-reference'],
    limitations: [
      'US product labeling is not proof of Iraqi registration, local product availability, or Iraqi-approved indication.',
      'openFDA explicitly warns not to rely on the data to make medical-care decisions.',
      'Manufacturer-submitted labels vary in completeness and structure; human review is required before clinical-rule use.'
    ],
    reviewedAt: REGISTRY_REVIEWED_AT
  },
  {
    id: 'NLM-RXNORM-CURRENT-PRESCRIBABLE',
    name: 'NLM RxNorm Current Prescribable Content',
    publisher: 'U.S. National Library of Medicine',
    url: 'https://www.nlm.nih.gov/research/umls/rxnorm/overview.html',
    jurisdiction: ['US'],
    contentDomains: ['drug-identity', 'normalized-names', 'rxnorm-identifiers', 'ingredient-product-relationships'],
    sourceKind: 'government-terminology',
    useStatus: SOURCE_USE.ATTRIBUTION_REQUIRED,
    ingestionStatus: 'candidate-adapter-after-validation',
    updateFrequency: 'monthly-with-weekly-updates',
    latestVerifiedRelease: '2026-12-07',
    latestReleaseFile: 'RxNorm_full_prescribe_12072026.zip',
    latestReleaseMd5: '39d54c59bc981c02b063b8f053d0bcc4',
    commercialReuse: 'NLM states Current Prescribable Content subset does not require a licence; include the requested NLM acknowledgement; full RxNorm includes additional source restrictions',
    attributionStatement: 'This product uses publicly available data courtesy of the U.S. National Library of Medicine (NLM), National Institutes of Health, Department of Health and Human Services; NLM is not responsible for the product and does not endorse or recommend this or any other product.',
    limitations: [
      'US-centric vocabulary and contains few or no Iraq-specific products.',
      'Use for terminology / identity matching only, not as clinical dosing or interaction evidence.',
      'Do not ingest the full dataset or proprietary source vocabularies without checking their individual restrictions.'
    ],
    reviewedAt: REGISTRY_REVIEWED_AT
  },
  {
    id: 'NLM-DAILYMED-SPL-API',
    name: 'NLM DailyMed SPL Web Services',
    publisher: 'U.S. National Library of Medicine',
    url: 'https://dailymed.nlm.nih.gov/dailymed/app-support-web-services.cfm',
    jurisdiction: ['US'],
    contentDomains: ['current-label', 'archived-label', 'label-version-history', 'label-update-date'],
    sourceKind: 'government-label-service',
    useStatus: SOURCE_USE.TERMS_REVIEW_REQUIRED,
    ingestionStatus: 'candidate-api-adapter; terms-and-field-rights-review',
    commercialReuse: 'confirm terms for each data component and retain manufacturer / SPL provenance',
    limitations: [
      'Represents US labeling, not Iraqi product authorization.',
      'Use ACTIVE / ARCHIVED status and label update timestamp; do not treat archived labels as current.',
      'Label text alone does not provide complete drug-drug interaction screening.'
    ],
    reviewedAt: REGISTRY_REVIEWED_AT
  },
  {
    id: 'PUBCHEM-PUG-REST',
    name: 'PubChem PUG-REST chemical properties',
    publisher: 'U.S. National Library of Medicine / National Center for Biotechnology Information',
    url: 'https://pubchem.ncbi.nlm.nih.gov/pug_rest/PUG_REST.html',
    jurisdiction: ['GLOBAL'],
    contentDomains: ['chemical-identifiers', 'chemical-formula', 'molecular-weight', 'inchi-key'],
    sourceKind: 'aggregated-chemical-reference',
    useStatus: SOURCE_USE.TERMS_REVIEW_REQUIRED,
    ingestionStatus: 'candidate-enrichment-only-not-ingestion-approved',
    automatedAccess: 'PUG-REST; sequential requests limited to no more than 5 per second',
    commercialReuse: 'PubChem aggregates data from many contributors; check contributor-level provenance and licence for each reused assertion before storage or redistribution',
    limitations: [
      'Chemical identifiers and computed properties only; not a drug product catalogue or clinical reference.',
      'Do not infer generic drug names, indications, doses, interactions, contraindications or product registration.',
      'Adapter output is candidate-only and blocked from catalogue ingestion until per-record provenance and reuse review is complete.'
    ],
    reviewedAt: REGISTRY_REVIEWED_AT
  },
  {
    id: 'DRUGBANK-CLINICAL-API',
    name: 'DrugBank Clinical API',
    publisher: 'DrugBank / OMx Personal Health Analytics',
    url: 'https://docs.drugbank.com/api-docs',
    jurisdiction: ['US', 'CA', 'EU'],
    contentDomains: ['drug-identity', 'drug-interactions', 'allergy', 'clinical-labels', 'contraindications'],
    sourceKind: 'commercial-clinical-drug-database',
    useStatus: SOURCE_USE.COMMERCIAL_PERMISSION_REQUIRED,
    ingestionStatus: 'commercial-evaluation-only',
    commercialReuse: 'commercial product use requires a separate commercial licence and API key; no content may be copied into RxORA before contract',
    limitations: [
      'Regional API availability is governed by the licence; Iraq is not listed as a selectable region in the inspected API documentation.',
      'Check regional coverage and product scope directly with the vendor before selection.'
    ],
    reviewedAt: REGISTRY_REVIEWED_AT
  },
  {
    id: 'FDB-MEDKNOWLEDGE',
    name: 'FDB MedKnowledge',
    publisher: 'First Databank (FDB Health)',
    url: 'https://www.fdbhealth.com/solutions/medknowledge-drug-database',
    jurisdiction: ['US', 'CA', 'INTERNATIONAL-CUSTOM'],
    contentDomains: ['drug-identity', 'interactions', 'allergies', 'contraindications', 'dosing', 'drug-pricing'],
    sourceKind: 'commercial-clinical-drug-database',
    useStatus: SOURCE_USE.COMMERCIAL_PERMISSION_REQUIRED,
    ingestionStatus: 'vendor-evaluation-only',
    commercialReuse: 'requires commercial vendor agreement and confirmation of Iraq product/formulary coverage',
    limitations: [
      'Vendor advertises drug content, clinical decision support and pricing; regional applicability for Iraq must be confirmed.',
      'Do not assume US or Canada coverage maps to Iraqi registration or pricing.'
    ],
    reviewedAt: REGISTRY_REVIEWED_AT
  },
  {
    id: 'MEDISPAN-API',
    name: 'Wolters Kluwer Medi-Span APIs',
    publisher: 'Wolters Kluwer',
    url: 'https://www.wolterskluwer.com/en/solutions/medi-span/medi-span-around-the-world/available-apis',
    jurisdiction: ['VENDOR-CONTRACT-DEFINED'],
    contentDomains: ['drug-interactions', 'duplicate-therapy', 'pregnancy', 'lactation', 'age', 'route-contraindications', 'pricing'],
    sourceKind: 'commercial-clinical-drug-database',
    useStatus: SOURCE_USE.COMMERCIAL_PERMISSION_REQUIRED,
    ingestionStatus: 'vendor-evaluation-only',
    commercialReuse: 'requires commercial vendor agreement and explicit confirmation of Iraq coverage / price content',
    limitations: [
      'Vendor documents broad API screening capabilities, but the availability of each data module and territory is contract-specific.',
      'Do not activate clinical checks until data dictionaries, coverage and local review are complete.'
    ],
    reviewedAt: REGISTRY_REVIEWED_AT
  }
]);

export const SOURCE_ID_ALIASES = Object.freeze({
  'WHO-AWARE-ANTIBIOTIC-BOOK-WEB-ANNEX-INFOGRAPHICS-2022-UPLOADED': 'WHO-AWARE-BOOK-2022-UPLOADED',
  'BNF-85-MARCH-SEPTEMBER-2023-UPLOADED': 'BNF-UPLOADED-MISMATCH'
});

export function getSourceById(sourceId) {
  const direct = SOURCES.find((source) => source.id === sourceId);
  if (direct) return direct;
  const legacyId = SOURCE_ID_ALIASES[sourceId];
  if (!legacyId) return null;
  const legacy = SOURCES.find((source) => source.id === legacyId);
  return legacy ? Object.freeze({ ...legacy, id: sourceId, legacyId }) : null;
}

export function isSourceEligibleForCommercialIngestion(source) {
  if (!source) return false;
  return [SOURCE_USE.PUBLIC_DOMAIN_CC0, SOURCE_USE.ATTRIBUTION_REQUIRED].includes(source.useStatus)
    && source.ingestionStatus === 'candidate-adapter-after-validation';
}
