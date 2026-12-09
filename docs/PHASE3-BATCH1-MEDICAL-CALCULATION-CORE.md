# RxORA Phase 3 — Batch 1: Medical Calculation Core

## Scope implemented

This batch introduces a deterministic calculation module and a bilingual calculation workspace for:

- Dose arithmetic using a measured weight and a dose amount already prescribed by a qualified professional.
- Separate `mg/kg/dose` and `mg/kg/day` pathways.
- Product concentration and `mL/dose` conversion.
- Optional user-entered single-dose and daily limits, reported independently and never silently capped.
- Mass and volume unit conversion (`mcg`, `mg`, `g`, `kg`, `µL`, `mL`, `L`).
- Basic IV fluid rate arithmetic (`mL/hour`) and optional drop-rate arithmetic (`gtt/min`) when the drop factor is supplied.
- Conversion from an already-prescribed medication rate (`mg/hour`) and a user-entered solution concentration to a mathematical pump rate (`mL/hour`).
- General dilution arithmetic using `C1 × V1 = C2 × V2`.
- User-triggered calculation history and CSV export for the current app session.

## Safety boundaries

- This is arithmetic software, not a prescribing, diagnostic or clinical decision-support engine.
- No medicine, dose, route, interval, duration, diluent, compatibility, stability or infusion protocol is selected or recommended.
- Age and patient-context flags are display context only. They are not yet matched against a validated medication reference source and do not adjust any calculation.
- The user must enter values already specified by a qualified prescriber or an approved local protocol.
- A limit check only compares the arithmetic result with the value manually entered by the user. It does not establish that the entered limit is correct or that a result is clinically safe.
- A dilution result is not a drug reconstitution instruction. Drug-specific reconstitution, diluent choice, compatibility, stability, sterility and beyond-use dating remain disabled until a validated protocol and clinical review are available.
- IV rate and drop-rate results are mathematical conversions only. They do not determine the fluid, prescribed treatment, pump programming or administration suitability.
- A missing maximum is displayed as `not checked`; the system does not infer a maximum.
- No clinical calculation history is sent to the server or persisted in browser storage. The current-session history is held in React memory and is lost when the app reloads/closes. CSV export is an explicit user action and may contain sensitive information.

## Calculation definitions

### `mg/kg/dose`

- `mg/dose = measured weight (kg) × prescribed amount (mg/kg/dose)`
- `mg/day = mg/dose × administrations/day`
- `mg/mL = product strength (mg) ÷ labeled product volume (mL)`
- `mL/dose = mg/dose ÷ mg/mL`

### `mg/kg/day`

- `mg/day = measured weight (kg) × prescribed amount (mg/kg/day)`
- `mg/dose = mg/day ÷ administrations/day`
- `mL/dose = mg/dose ÷ mg/mL`

### IV fluid rate

- `mL/hour = total volume (mL) ÷ time (hours)`
- When a drop factor is entered: `gtt/min = (volume (mL) × drop factor (gtt/mL)) ÷ time (minutes)`

### Medication infusion rate conversion

- `concentration (mg/mL) = medicine amount (mg) ÷ final solution volume (mL)`
- `mL/hour = already-prescribed rate (mg/hour) ÷ concentration (mg/mL)`

### General dilution

- `C1 × V1 = C2 × V2`
- `stock volume (V1) = target concentration (C2) × final volume (V2) ÷ stock concentration (C1)`
- `calculated diluent volume = final volume − stock volume`

## Engineering notes

- Calculation routines live in `miniapp/src/medical/calculations.js` with TypeScript declarations in `calculations.d.ts`.
- UI lives in `miniapp/src/MedicalCalculationWorkspace.tsx` and is rendered in the existing calculator route.
- History is capped at 100 entries per app session and is not server-persisted.
- Calculation engine version is `3.1.0-batch1` and appears in result metadata/history.
- Automated math tests are in `tests/medical-calculations.test.js`.
- No database schema change or migration is part of this batch.

## Required before clinical enablement

1. Select an authoritative drug-information provider with documented licensing/usage rights and jurisdictional coverage.
2. Define medication-specific rule schemas and source/version tracking.
3. Have dose rules and protocols independently reviewed by qualified pharmacists/physicians.
4. Add protocol-specific boundary test vectors and clinical validation.
5. Complete privacy, consent, retention, access-control and regulatory review before storing or processing real patient health information.
