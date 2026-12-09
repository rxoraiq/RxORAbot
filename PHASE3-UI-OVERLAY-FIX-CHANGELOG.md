# RxORA Phase 3 — UI Overlay Fix

## Scope
This is a focused follow-up to `RxORA-Phase3-UI-Refinement-Patch.zip`. It fixes only the keypad and dropdown surface contrast issues visible in the latest mobile screenshots. It does not redesign the review sections, Trust Layer, navigation, calculations, or data model.

## Changes
- Adds a complete dark-theme token set to the keypad backdrop because the keypad is portaled to `document.body` and cannot inherit CSS variables scoped to `.app`.
- Gives the numeric keypad sheet an explicit opaque surface in dark, light, and black themes, with a darker modal scrim behind it.
- Makes the app's custom dropdowns and tool menus fully opaque in all three themes and removes the glass blur from those popup surfaces so text behind the menu cannot bleed through.
- Raises the open medical-select/tool-picker stacking level so the menu remains above nearby cards.
- Adds an explicit `is-open` state class to the medical select wrapper for reliable stacking.

## Preserved
- Existing input logic and validation.
- Dose, infusion, dilution, unit-conversion and trust-layer behavior.
- Patient/health/medication review accordion layout.
- Existing theme palette, typography, and navigation.

## Validation
- `npm test`: 30 passed, 0 failed in the isolated verification workspace.
- `npm run build`: not independently verified in the artifact workspace because its Vite package directory is an empty placeholder. Run the build in the actual Termux project after applying this patch.
