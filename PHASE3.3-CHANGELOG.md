# RxORA Phase 3 — Batch 3.3: Trust Layer Foundation

## Added
- Added a versioned medical Trust Layer registry with explicit source metadata fields: source, source version, source update date, local review date, jurisdiction and coverage.
- Added separate coverage domains for drug monographs, interactions, contraindications, special populations, renal/hepatic adjustments, pediatric dosing, alternatives and regional prices.
- All domains intentionally remain `unavailable` because no licensed/approved clinical drug source has been connected or independently reviewed.
- Added a fail-closed resolver: missing, incomplete, unreviewed or unrecognized coverage cannot become a verified/negative clinical result.
- Added a bilingual Trust Layer status panel to Patient & Medication Review, showing that clinical checks are not performed and source metadata is unavailable.
- Strengthened deterministic calculation input validation by rejecting unsupported dose-basis and infusion-duration-unit values.
- Added automated Trust Layer and invalid-enum tests.

## Safety boundaries
- This batch does not add drug facts, dose tables, interaction results, contraindication rules, medication alternatives or prices.
- No source provider, API key, licence, database, patient record persistence, backend endpoint or migration is configured.
- The Trust Layer status is a transparent capability declaration, not clinical verification.
- No negative interaction result or medication-safety clearance may be shown while coverage is unavailable.

## Validation
- `npm test`: pending final run after dependency restoration.
- `npm run build`: pending; the current workspace's `vite` executable is missing and `npm ci` timed out in this environment.
- No Telegram deployment, database migration, Git commit or Git push was performed.

## Files changed
- `miniapp/src/medical/trust-layer.js`
- `miniapp/src/MedicalCalculationWorkspace.tsx`
- `miniapp/src/medical/calculations.js`
- `tests/medical-trust-layer.test.js`
- `tests/medical-calculations.test.js`
- `docs/PHASE3.3-APPLY-TERMUX.md`
