# RxORA Phase 3 — Batch 2 Changelog

## Added
- Replaced native phone keyboards for numeric calculator fields with a touch-friendly RxORA keypad.
- Added decimal-safe, integer-only, backspace, clear, confirm and phone-keyboard fallback controls.
- Applied the custom keypad to dose, unit, infusion, dilution, patient age, height and weight inputs.
- Added a dedicated Patient & Medication Review tab for a local session-only patient alias, age, age group, measured height/weight, sex (when relevant), allergy status/details, current medicines, comorbidities, kidney/liver context, pregnancy/breastfeeding context, and medication/prescription details.
- Added visible input-completeness and clinical-verification states; clinical verification remains explicitly not performed while no trusted drug source is connected.
- Added a step-by-step calculation audit trail and explicit notice that drug-specific dose appropriateness, interactions and contraindications have not been checked.
- Changed calculator tabs from a clipped horizontal strip to an adaptive grid so all tools remain visible on narrow mobile screens.
- Added improved touch targets, responsive spacing and a bottom-sheet numeric keypad styled by the active theme.
- Fixed missing translations for patient context and age-group labels.
- Kept patient/medication review details in component memory only; no health-profile persistence, server upload, database schema or migration was added.

## Safety boundaries
- The keypad only edits numeric text. The deterministic calculation engine remains responsible for validating numeric inputs.
- No clinical rules, dosing references, drug interactions, contraindications or adverse-effect content were fabricated or activated.
- Medication fields are user-entered context only; free-text entries are not parsed or represented as a verified medicine record.
- Input completeness is not clinical verification.
- The user may switch to the device keyboard for accessibility or preference.

## Validation
- Added four tests for numeric keypad input handling.
- TSX syntax transpilation passed for the modified workspace and App entry files.
- Full Vite production build could not be run in this container because the local checkout does not contain installed Vite/React packages. Run `npm ci`, `npm test` and `npm run build` in Termux before considering the patch applied.
