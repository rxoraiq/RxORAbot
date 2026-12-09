# RxORA — Phase 3 UI Refinement Patch

## Scope
This patch is based on the uploaded Phase 3 Batch 2.1 files. The Trust Layer module supplied by Batch 3.3 is a prerequisite and must already exist in the project; Batch 2.1 is the newer overlay for shared files. It is an interface refinement only; it does not replace the arithmetic engine, trust registry, backend, database, Telegram runtime, or owner configuration.

## Changes
- Replaced the six-button calculator tool grid with a single branded dropdown selector.
- Replaced native browser select controls in the medical workspace with consistent app-styled dropdowns, including outside-click and Escape dismissal.
- Split the unit converter into Mass and Volume categories; destination choices now stay within the selected dimension.
- Reorganized Patient & Medication Review into collapsible sections for patient details, health context, medication/prescription, Trust Layer details, and completeness details.
- Kept a compact completeness overview and the unavailable clinical-verification warning visible.
- Preserved Batch 2.1 dose-basis labels, drop-rate warnings, fail-closed Trust Layer, numeric validation and session-only data handling.
- Standardized keypad key direction for RTL/LTR, added live value announcement and Escape-to-close, and constrained its height on short viewports.
- Increased the workspace bottom safe area to reduce overlap with the fixed mobile navigation.

## Explicitly not included
- No clinical knowledge, dose tables, drug interaction checks, safety clearance, treatment recommendations, or source integration.
- No patient data persistence, API, database or subscription changes.
- No changes to private configuration, `.tgcloud`, secrets, deployment or Telegram runtime.
- No Git commit/push, TgCloud push or migration.

## Validation status
The uploaded archives contain patch files rather than the complete repository. Therefore a full TypeScript/Vite build cannot be truthfully claimed from this patch workspace alone. Apply the patch to the repository that already passed Batch 2.1 and run the supplied test/build commands before accepting it.
