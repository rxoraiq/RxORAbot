# RxORA Phase 3 — UI Overlay Refinement

## Scope
This patch follows the previously applied `Phase3-UI-Overlay-Fix` patch. It addresses only the remaining keypad context visibility, patient-review dropdown layering, and review-section accordion behavior.

## Changes

1. Numeric keypad backdrop
   - Removed backdrop blur while the keypad is open.
   - Reduced backdrop darkness so the user can still recognize the underlying fields and nearby page context.
   - Kept the keypad sheet itself fully opaque and visually prominent.
   - Added a responsive maximum sheet height and contained scrolling on shorter viewports.

2. Patient and medication review dropdowns
   - Added a temporary `has-open-select` class to the owning review/context panel while a custom dropdown is open.
   - Raises the owning panel above sibling panels, fixing the stacking-context issue that allowed later cards to paint over the dropdown.
   - Uses fully opaque theme-specific dropdown surfaces with no backdrop blur.
   - Keeps the existing outside-click and Escape behavior; opening another select closes the previous one.

3. Exclusive review sections
   - Patient information, health context, medication/prescription information, Trust Layer, and input completeness now behave as one accordion group.
   - Opening one section closes the previously open section; clicking the currently open section closes it.
   - Input values remain controlled by the parent component state and are retained when a section is collapsed.

## Preserved
- Dose, infusion, dilution, and unit calculation logic.
- Numeric input validation logic.
- Trust Layer status and safety language.
- Local-only review data behavior.
- Navigation, themes, and other page sections.

## Validation
- Existing Node test suite: 30/30 passed in the isolated worktree.
- TypeScript/TSX syntax transpilation: to be reported separately in the patch validation note.
- Full Vite production build could not be run in the isolated worktree because the Vite executable/package files are incomplete there. Run `npm run build` in the user's Termux project after applying this patch.

No deploy, database migration, Git commit, or push is included.
