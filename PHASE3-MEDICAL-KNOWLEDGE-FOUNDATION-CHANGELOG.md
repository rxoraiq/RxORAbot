# RxORA Phase 3 - Medical Knowledge Foundation

Version: 1.0.0
Date: 2026-12-09
Target: Iraq first / Hybrid sources / Integrated medication knowledge

## Included

- New dedicated backend module: `tgcloud/lib/medical-knowledge/`.
- Internal registry for Iraqi official sources, international open sources, uploaded references and licensed vendor candidates.
- Source permission / jurisdiction / coverage limitations and ingestion statuses.
- Medication, product, clinical fact, evidence and price observation contracts.
- Conservative Arabic/English medication query normalization.
- Source/evidence validation and fail-closed clinical evidence gate.
- Shared provenance envelope for future AI assistant, prescription extraction, dose-calculation context, safety checks and pricing consumers.
- Empty local medicine catalogue intentionally marked `not-populated`.
- 14 new unit tests.

## Not included by design

- No copied BNF monographs, Injectable Drugs Guide instructions, bpacnz treatment tables, or WHO CC BY-NC-SA clinical content.
- No active dosing rules, interactions, contraindications or injectable instructions.
- No live GUDEA, KIMADIA, FDA, RxNorm, DailyMed or paid vendor connection.
- No prices imported.
- No changes to `tgcloud/schema.js`, no SQL tables, no migrations, no patient data persistence.
- No wiring to the AI model, OCR reader or current dose UI yet; the shared backend contract is prepared for the next integration work.
- No deploy, Git commit or Git push.

## Test results in the reconstructed uploaded project

- `npm test`: 44 passed, 0 failed.
- `node --check` across the new JavaScript files: passed.
- Three new JSON contract/catalog files parsed successfully.
- Vite build was not rerun here because `node_modules` is excluded from the audit archive and no frontend file was modified.

## Important source decisions

- The uploaded BNF file has a cover labelled BNF 89 March-September 2025 but internal imprint text identifies BNF 85 / 2023 copyright. It is quarantined pending provenance and licence verification.
- Injectable Drugs Guide 2011 and bpacnz 2023 state reuse restrictions; no content tables were ingested.
- Uploaded WHO AWaRe 2022 web annex states CC BY-NC-SA 3.0 IGO; commercial use requires permission.
- GUDEA is the best identified Iraqi public product/official-price verification candidate, but public pages do not document a bulk API; the service says not every medicine is yet registered in the system.
- KIMADIA award tables are stored only as a procurement-award price source type, never as retail patient prices.
- openFDA SPL is Public Domain / CC0 but is US label data and expressly not a stand-alone medical-care decision source.
- RxNorm Current Prescribable Content is a no-licence subset with NLM attribution requested, but it is US-centric and used only as a terminology candidate.
