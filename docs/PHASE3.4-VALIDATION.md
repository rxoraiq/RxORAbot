# Phase 3.4 — Final Medical Calculation Validation

## Scope
This phase validates deterministic arithmetic and software input handling only. It does not validate any medicine-specific dose, treatment protocol, infusion suitability, reconstitution method or clinical decision.

## Audited calculation areas
- `mg/kg/dose` and `mg/kg/day`, including daily division and concentration-to-volume arithmetic.
- Optional maximum single-dose and daily comparisons, with independent statuses and no silent capping.
- Mass and volume unit conversion within the same dimension.
- Fluid rates in mL/hour and optional mathematical drops/minute conversion.
- Conversion from an already prescribed mg/hour rate to a mathematical mL/hour rate.
- General dilution arithmetic using C1V1=C2V2; this is not drug reconstitution guidance.

## Phase 3.4 engineering changes
- Reject non-object input containers before reading properties.
- Apply consistent finite-positive input validation and a numeric ceiling to derived values as well as inputs.
- Validate supported unit keys explicitly instead of relying on inherited object properties.
- Keep maximum-dose comparisons unrounded and independent; preserve the entered calculation result when a warning is raised.
- Expand boundary, malformed-input, overflow, underflow, unit-pair and formula tests.
- Add separate adult-context, pediatric-context and neonatal-context arithmetic fixtures. The fixtures are synthetic test data and must never be treated as clinical reference values.
- Update automated GitHub checks to run `npm test` before `npm run build`.

## Explicit non-goals and clinical limitations
- No adult, pediatric or neonatal dose range is introduced.
- No minimum or maximum body weight by population is asserted.
- No medicine-specific maximum dose is embedded.
- User-entered maximum values are not verified by the engine.
- Age-group, pregnancy, lactation, renal and hepatic context fields do not alter calculations.
- A successful arithmetic test does not mean that a prescription is appropriate, safe, complete or compatible with a product.
- The UI's two-decimal display is not a clinical rounding instruction; limit comparisons use the unrounded calculation result.
- Clinical decision support remains blocked pending authoritative source coverage, jurisdiction validation and independent pharmacist/physician review.

## Validation commands
Run from the repository root:

```bash
npm test
npm run build
git diff --check
```

The test command uses Node's built-in test runner. The build command checks the Mini App production bundle. Neither is a clinical validation or a production deployment approval.

## Release gate
Phase 3.4 is not approved for clinical decision support until an appropriately qualified clinical reviewer has assessed the calculator's intended use, mathematical test vectors, display and warning behavior, relevant patient populations, operational workflow and local regulatory requirements. No migration or TgCloud deployment is part of this phase.
