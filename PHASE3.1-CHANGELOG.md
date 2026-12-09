# RxORA Phase 3 — Batch 1 Changelog

## Added
- Extracted dose calculations into a deterministic, independently testable calculation module.
- Implemented separate arithmetic for `mg/kg/dose` and `mg/kg/day`.
- Added calculated concentration, mg per dose, mg per day and mL per dose.
- Added optional manual single-dose and daily limit comparisons with explicit `not checked` states.
- Added mass and volume unit conversions.
- Added basic IV fluid rate, optional drop-rate and prescribed medication infusion-rate conversions.
- Added general `C1V1=C2V2` dilution arithmetic.
- Replaced the inline calculator with a bilingual five-tab workspace: Dose, Units, IV & Infusion, Dilution, and History & Reports.
- Preserved patient age/context flags as context-only values; they do not influence formulas and are not matched to clinical rules.
- Added in-session calculation history (up to 100 entries) and user-triggered CSV export.
- Added engine version metadata and bilingual safety notices.
- Added automated math tests for core formulas, invalid input, unit dimensions and limit comparisons.
- Added loopback-only Local Demo Mode for browser preview without Telegram initData.
- Added a synthetic preview profile and non-purchasable placeholder plans; no mock Telegram identity is generated.
- Added explicit guards so payments, code redemption, subscription changes and account deletion do not call the backend in local preview.
- Kept local language/theme preferences and calculation history in the browser session only.
- Added automated tests for Local Demo activation boundaries.

## Safety / intentionally not enabled
- No drug-specific dose recommendation or preloaded dosing table.
- No drug reconstitution instructions, diluent recommendations or compatibility/stability determinations.
- No clinically validated infusion protocol or pump programming recommendation.
- No persistent patient profile or server-side calculation history.
- No database schema changes, migrations, TgCloud deployment or Git push.

## Validation
- `npm test`: 16 tests passed (8 medical-engine tests, 4 local-preview boundary tests, 4 existing bot tests).
- TSX/TypeScript syntax transpilation passed for App.tsx, telegram.ts and MedicalCalculationWorkspace.tsx.
- A full Vite build could not be repeated in this packaging environment because dependency installation timed out; run `npm test` and `npm run build` in Termux after applying this local-preview patch.
