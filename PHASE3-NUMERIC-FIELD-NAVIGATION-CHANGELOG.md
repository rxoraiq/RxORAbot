# RxORA Phase 3 — Numeric Field Navigation & Preview

## Scope
This patch follows `RxORA-Phase3-UI-Overlay-Refinement-Patch`. It changes only numeric input focus, next-field navigation, and the active-field preview behavior.

## Changes
1. Replaced the previous close-then-programmatic-click navigation with an explicit `rxora:activate-numeric-field` event handled by each numeric Field component.
2. The Next field button now advances to the next visible, enabled numeric input in document order. Non-numeric dropdowns are skipped.
3. The next field opens its own keypad, updates the keypad title/value/unit, receives focus, and remains visibly highlighted while keypad buttons are being pressed.
4. Opening the keypad from either the input box or calculator icon focuses the active field and scrolls it into the unobstructed upper viewport area when needed.
5. The Next field control is disabled on the last visible numeric field to avoid a dead-end action.
6. Existing controlled input state is preserved; switching fields does not clear or reset values.

## Preserved
- Dose, unit conversion, infusion, and dilution calculations.
- Numeric sanitization and integer-only behavior.
- Review accordions, dropdown styling, Trust Layer, and local-only review data.
- Existing keypad theme and layout.

## Validation
Run `npm test`, `npx tsc --noEmit`, and `npm run build` in the user's Termux project. No deploy, migration, Git commit, or push is included.
