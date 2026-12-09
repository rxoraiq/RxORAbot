# RxORA Phase 3 — Batch 3.4: Final Medical Calculation Validation

## Added and hardened
- Input-container validation for all object-based calculation functions.
- Consistent numeric range checks for derived values as well as user inputs.
- Explicit validation of unit keys before mass/volume conversion.
- Maximum single-dose and daily limit boundary tests; results are not silently capped.
- Separate synthetic arithmetic test fixtures for adult, pediatric and neonatal contexts.
- Expanded negative tests for malformed inputs, invalid enums, unsupported units, non-finite values, overflow and underflow.
- Documentation of numeric engineering guards and clinical limitations.
- CI workflow now runs `npm test` as well as the production build.

## Safety boundaries
- No clinical dose values, population-specific dose bands, drug facts or treatment recommendations have been added.
- The calculator remains deterministic arithmetic only.
- Adult, pediatric and neonatal cases are synthetic engineering fixtures, not clinical evidence.
- Entered maximum values remain user-supplied and are not independently validated.
- No clinical decision support is enabled by this phase.
- No schema migration, data import, TgCloud deployment or private configuration change is included.

## Validation status
- Automated tests: must be run in the target Termux working copy after applying the patch.
- Production build: must be run after dependency availability is confirmed.
- Clinical review: required before any production decision-support use.

## Files changed
- `miniapp/src/medical/calculations.js`
- `tests/medical-calculations.test.js`
- `docs/DOSE-CALCULATOR-SAFETY.md`
- `docs/PHASE3.4-VALIDATION.md`
- `.github/workflows/check.yml`
