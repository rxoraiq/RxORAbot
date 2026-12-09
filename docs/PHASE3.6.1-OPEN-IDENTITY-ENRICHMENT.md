# Phase 3.6.1 — Open identity enrichment (review-only)

## Base and scope

- Base commit: `9f6ae7430d71627f4328b5ab4dbaa8482605ecc9` (Phase 3.5.2 merge).
- Scope: add narrow metadata adapters for DailyMed v2 SPL and PubChem PUG-REST.
- No database schema, production catalogue, clinical rules, OCR, AI provider, or deployment changes.

## DailyMed v2 SPL

The official NLM service supports GET-only REST resources and JSON responses. `/spls` supports `drug_name`, `name_type`, `rxcui`, `setid`, and pagination. The adapter accepts the documented v2 `data[]` shape and legacy `COLUMNS`/`DATA` shape. It retains only SET ID, SPL version, title, published date, and API metadata. It does not fetch the SPL body or store any label section.

DailyMed labels are submitted by manufacturers. A public API does not automatically grant unrestricted redistribution rights to all contributed label content. This phase therefore keeps `NLM-DAILYMED-SPL-API` in `terms-review-required`, and the candidate adapter does not mark labels current: ACTIVE / ARCHIVED status must be checked from the download response header. DailyMed results are US-only and never prove Iraqi product registration.

## PubChem PUG-REST

The adapter retains only the requested chemical properties: CID, IUPAC name, molecular formula, molecular weight and InChIKey. It does not import synonyms, drug labels, indications, dosage, interactions or other clinical assertions. PubChem contains data from many contributors; some datasets have individual licensing restrictions. The output is explicitly marked `contributorProvenanceRequired: true`, `catalogImportAllowed: false`, and `pending-contributor-provenance-review`.

PUG-REST requests must be throttled to no more than five per second. The preview script is sequential and inserts a 300 ms pause between requests.

## Preview command

Create a UTF-8 text file with one generic/ingredient name per line (comments may start with `#`), then run:

```bash
node scripts/fetch-open-identity-candidates.js \
  "$HOME/storage/downloads/rxora-medical-sources/iq-drug-names.txt" \
  "$HOME/storage/downloads/rxora-medical-sources/open-identity-preview-2026-12-10.json"
```

The script caps each run at 200 names, stores a local review-only JSON output outside the repository when given the recommended path, hashes the fetched response bodies, and records query outcomes. It does not import data into `medications.catalog.json`, the database, or clinical decision support. Do not commit the generated candidate JSON or raw downloaded data.

## Existing identity data path

The repository already includes the NLM RxNorm Current Prescribable Content downloader, checksum verification, RRF parser, and non-writing preview pipeline. Run `bash scripts/download-rxnorm-cpc.sh` separately to download and validate the currently pinned CPC release. The CPC is US-centric and must remain `foreign-reference-only`; it is not an Iraqi formulary.

The existing openFDA SPL adapter retains identity metadata only. FDA label data are US product submissions and openFDA explicitly warns against using the API alone for medical-care decisions.

## Uploaded PDFs and reuse boundaries

- bpacnz antibiotic guide: New Zealand-specific, copyrighted guidance; not copied into RxORA.
- WHO AWaRe 2022 Web Annex: CC BY-NC-SA 3.0 IGO; commercial use requires WHO permission; not copied or adapted into the commercial catalogue.
- Injectable Drugs Guide (2011): all-rights-reserved reference; not copied. It is also too old to be the sole current source for compatibility, stability or preparation instructions.
- Uploaded BNF-labelled PDF: internal cover/imprint edition conflict (cover says BNF 89; imprint identifies BNF 85 and 2023 copyright). Quarantined; no monographs copied.

Source and licence metadata remain in the internal source registry. Required attribution and licence obligations must not be removed from the product where applicable. “Do not publish source files” is not a substitute for obtaining reuse rights.

## Validation and release gate

Run `bash scripts/validate-phase-3.6.1-termux.sh`. The patch adds no schema migration and no deploy command. A pharmacist/physician review is still required before any clinical facts can be activated. The new adapters are metadata/candidate-only, not clinical decision support.
