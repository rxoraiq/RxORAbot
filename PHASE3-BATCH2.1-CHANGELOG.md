# RxORA — Phase 3 / Batch 2.1
## Calculation Safety & UX Refinement

This patch continues the already approved Phase 3 sequence. It is a refinement of Batch 2 input/review and Batch 3.3 trust behavior; it does not start a new phase or replace earlier batches.

### Calculation safety
- Dose input unit now follows the selected basis: `mg/kg/dose` or `mg/kg/day`.
- The selected dose basis is repeated beside the calculated result, and the basis-specific unit is retained in session history.
- Single-dose amount, daily total and calculated concentration remain separately displayed.
- Maximum single/daily values are explicitly described as manually entered comparison limits, not RxORA-approved clinical limits.
- Required inputs are listed when a dose calculation is incomplete; product strength and labeled product volume are separately identified as required concentration inputs.
- Infusion calculation classifies drop-rate output as below-one, fractional, whole-count or not-calculated. Values are not rounded automatically.
- A result below one drop per minute is labeled as a mathematical rate and accompanied by a high-visibility warning that it cannot be used as a whole-drop operational setting. Fractional drop counts also receive a warning.
- Derived infusion rates are checked for finite, supported numeric ranges before returning results.

### Numeric keypad and entry validation
- Empty keypad values display as empty (`—`) instead of implying a typed zero.
- Added a Next field action that advances to the next visible numeric field.
- Device keyboard input is sanitized conservatively: negative signs, scientific notation, malformed decimals and over-length input are rejected without silently changing the existing value.
- Integer-only fields reject decimal separators; decimal fields accept one decimal separator, including a comma decimal entry.

### Patient & medication review
- Replaced the generic `0/5` count with separate Patient, Medication & Prescription, and Health Context completeness sections.
- Each section shows completed/missing counts, a progress indicator and the individual fields that remain incomplete.
- Completeness is explicitly described as data-entry coverage only, not clinical verification.
- The existing fail-closed Trust Layer state remains unchanged: no connected trusted drug source means interactions, contraindications and medication safety remain unavailable.

### Localization and mobile UX
- Added Arabic translations for specific calculation errors and the new safety/completeness messages.
- Increased the Medical Calculation workspace's bottom padding/scroll margin to reduce overlap with the floating bottom navigation.
- Added responsive completion cards and keypad action layout.

### Tests added
- Drop-rate classification for below-one, fractional and whole-count outputs.
- Rejection of non-finite derived infusion flow rates.
- Positive product strength and labeled volume validation before concentration calculation.
- Device keyboard rejection/sanitization cases for negative, scientific, malformed, integer-only, decimal-comma and over-length input.

### Explicitly not included
- No drug database, drug interaction checker or clinical dosing reference was invented or activated.
- No clinical verification, contraindication clearance or treatment recommendation is claimed.
- No database schema, endpoint, subscription, owner configuration, deployment or Telegram runtime changes are included.
- No Git commit/push, TgCloud push or database migration was performed.
