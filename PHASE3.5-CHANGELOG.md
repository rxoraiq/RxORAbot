# RxORA Phase 3 — Batch 3.5.1: Drug Safety Framework Foundation

## Added
- Added a domain catalogue for interactions, allergy screening, contraindications, precautions, duplicate therapy, renal/hepatic adjustments, pregnancy, lactation, pediatric safety, adverse effects and monitoring.
- Added a fail-closed safety assessment envelope with explicit `unavailable`, `needs-review`, `conflicting`, `expired` and `evidence-ready-not-assessed` states.
- Required explicit medication identity confirmation before a record's facts can contribute to a safety evidence review.
- Reused the existing medical evidence gate for source registration, permissions, jurisdiction, population and clinical review checks.
- Added tests proving that candidate identity, missing coverage, unlicensed sources, label metadata, conflicting evidence and population/jurisdiction mismatches cannot produce clinical clearance.

## Safety boundaries
- No drug interaction, allergy, contraindication, precaution, duplicate-therapy, adjustment, pregnancy/lactation, pediatric, adverse-effect or monitoring rules were added.
- No positive or negative clinical result is produced; `clinicalResult` remains null and every domain remains `checked: false`.
- An evidence gate pass is labelled `evidence-ready-not-assessed`; it is not a safety conclusion.
- openFDA and RxNorm remain non-clinical decision sources; commercial vendor sources remain blocked until contracts and local coverage are verified.
- No database migration, production knowledge import, patient-data persistence, TgCloud deployment or private configuration change is included.

## Validation
- Run the full repository test suite and production build in the isolated Termux worktree before commit.
- Independent clinical and legal review is still required before clinical source activation.

## Files
- `tgcloud/lib/medical-knowledge/drug-safety-engine.js`
- `tgcloud/lib/medical-knowledge/index.js`
- `tgcloud/lib/medical-knowledge/contracts.js` (adds the duplicate-therapy clinical domain)
- `tests/drug-safety-engine.test.js`
- `docs/PHASE3.5-DRUG-SAFETY-FOUNDATION.md`
- `docs/PHASE3.5-APPLY-TERMUX.md`
