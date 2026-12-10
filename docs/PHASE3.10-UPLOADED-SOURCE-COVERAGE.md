# Phase 3.10 — Five-source full-page coverage and structured discovery

## Purpose

This phase creates a page-level inventory for the five PDFs registered in `rxoraiq/RxORA-Medical-Sources` release `phase-3.10.1`. It records source identity, source-file SHA-256, page-text SHA-256, page number, word/character counts, and non-clinical topic/field discovery signals. It does not retain source page text or reproduce protected tables, monographs, dosing instructions, injectable instructions or infographics.

The central release is the source of truth for source IDs, filenames, expected page counts and source-file fingerprints. The local builder fails closed when any PDF fingerprint or page count differs from that release.

## Registered sources and page coverage

| Central source ID | Uploaded PDF | Expected pages | Jurisdiction / scope | Use boundary |
|---|---|---:|---|---|
| `BPAC-NZ-ANTIBIOTIC-GUIDE-2023-UPLOADED` | Updated Antibiotic Guidelines.pdf — May 2024, version 2024-3.5; ©2023 | 43 | New Zealand primary care | Topic/field discovery only unless reuse permission is confirmed; not Iraqi prescribing guidance |
| `INJECTABLE-DRUGS-GUIDE-2011-UPLOADED` | Injectable drugs guide (1).pdf — first published 2011 | 928 | UK injectable reference | All rights reserved; no monograph, preparation, compatibility or stability import without written permission; historical edition |
| `WHO-AWARE-ANTIBIOTIC-BOOK-WEB-ANNEX-INFOGRAPHICS-2022-UPLOADED` | The WHO Antibiotics Book 2022.pdf — Web Annex: Infographics | 160 | WHO/global | CC BY-NC-SA 3.0 IGO; attribution and ShareAlike apply to permitted non-commercial reuse/adaptation; commercial use requires permission; third-party rights may differ |
| `BNF-85-MARCH-SEPTEMBER-2023-UPLOADED` | ALGrawany BNF-89th March-september  2025.pdf — internal identity BNF 85, March–September 2023 | 1,906 | UK formulary | Provenance conflict quarantined: filename says BNF 89 / 2025, internal imprint says BNF 85 / 2023; all rights reserved; no content ingestion |
| `BNF-FOR-CHILDREN-2022-2023-UPLOADED` | BNF for children 2022-2023 (1).pdf — September 2022–2023 | 1,315 | UK paediatric formulary | All rights reserved; no paediatric monograph or dosing-regimen reproduction without required permission/licensing; not an Iraqi national guideline |

**Expected total: 4,352 pages.** The 2022 WHO file is the Web Annex: Infographics, not the complete WHO AWaRe antibiotic book. The BNF file whose filename says 89th / 2025 is internally BNF 85 / 2023 and remains provenance-quarantined. These facts are preserved rather than silently normalised.

## Compatibility and source identifiers

The central canonical IDs above are emitted into new coverage manifests. The older Telegram V2 identifiers `WHO-AWARE-BOOK-2022-UPLOADED` and `BNF-UPLOADED-MISMATCH` remain accepted as aliases for backward compatibility. Existing BPAC and injectable IDs are unchanged.

## What is indexed

- Source identity, publication/version metadata, jurisdiction, rights/provenance status and use boundary.
- Per-page page number, normalized page-text SHA-256, character count and word count.
- Source-specific topic tags and medication-field discovery signals.
- Paediatric domains for BNFC, including age/weight bands, paediatric dosage signals, formulation/preparation, route, cautions and monitoring.

Tags are discovery signals only. They are not extracted clinical conclusions. A page may have zero or multiple tags. Absence of a tag does not prove that the topic is absent.

## Rights and clinical safety gates

- No raw page text, source tables, monographs, doses, preparation instructions or infographics are written to the coverage manifest.
- Coverage records cannot be imported as medication records or clinical facts.
- No source registration or page tag establishes Iraqi applicability, local product registration, clinical safety, dose appropriateness, interaction status or availability.
- WHO CC BY-NC-SA conditions and separate third-party rights must be respected; commercial use requires appropriate permission.
- BNF 85 / 2023 remains provenance-quarantined because the uploaded filename conflicts with the PDF's internal edition identity.
- BNF for Children and the other proprietary references remain rights-restricted; metadata indexing does not grant content-reuse permission.
- The 2011 injectable reference is historical and cannot be treated as a current sole clinical authority.
- bpacnz is written for New Zealand and is not an Iraqi treatment guideline.
- `clinicalUseEligible` and `catalogueImportAllowed` remain `false` for every indexed source.

## Run in Termux

Install Poppler if `pdfinfo` or `pdftotext` is missing:

```bash
pkg install poppler
```

Keep the original PDFs in Downloads and run:

```bash
node scripts/build-uploaded-source-coverage.js \
  "$HOME/storage/downloads/Updated Antibiotic Guidelines.pdf" \
  "$HOME/storage/downloads/Injectable drugs guide (1).pdf" \
  "$HOME/storage/downloads/The WHO Antibiotics Book 2022.pdf" \
  "$HOME/storage/downloads/ALGrawany BNF-89th March-september  2025.pdf" \
  "$HOME/storage/downloads/BNF for children 2022-2023 (1).pdf" \
  "$HOME/storage/downloads/rxora-uploaded-source-coverage-3.10.json"
```

The builder refuses to overwrite an existing output and refuses output paths inside the Git repository. It validates each file SHA-256 against the central phase-3.10.1 source record and requires exact page counts: 43, 928, 160, 1,906 and 1,315 respectively. The generated JSON is a local audit artifact; keep it outside Git. It contains hashes and page metadata, not page text.

## Validation

Run:

```bash
node --test tests/source-coverage.test.js tests/medical-knowledge.test.js
npm test
npm run build
```

Tests cover all five canonical IDs, legacy aliases, SHA-256 pins, exact page coverage, BNFC paediatric field signals, and fail-closed rights/clinical activation flags. This phase does not change the database, catalogue records, Telegram handlers, webhook, TgCloud state or deployment.
