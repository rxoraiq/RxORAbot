# RxORA V2.4 — Phase 2.5 UI Refinement

## Scope
This is a Mini App frontend-only refinement. The project package version remains `2.3.1` until the full V2.4 release is reviewed and approved.

## Changes

### Three appearance themes
- Added a dedicated OLED Black theme alongside the existing Dark and Light themes.
- Theme selection is available from the full Settings page and the desktop quick-settings area.
- Persists the selected theme locally and synchronizes Telegram header, background, and bottom-bar colors when supported.

### No floating navigation or menu layers
- Removed the floating mobile navigation/settings drawer and its backdrop.
- Settings now opens as a regular in-app page with account summary, navigation links, preferences, support, and policy links.
- Replaced all native HTML `<select>` controls with a reusable in-flow dropdown component.
- Dropdown options expand beneath their trigger in the document flow; they do not appear as floating popovers or native Android selection menus.
- Plan details, usage limits, terms, privacy, medical safety, payment/refund, and activation-code controls remain inline expandable sections.
- Destructive-action confirmations (for example deleting data, cancelling renewal, refunding, or revoking a code) remain explicit confirmations for safety; these are not navigation menus.

### Premium membership presentation
- Reworked the membership hero with a vivid violet gradient and RxORA branding.
- Reworked plan cards into a horizontal, touch-scrollable selector with a clear selected state.
- The detail panel shows the selected plan's actual catalog description, duration, current configuration/availability, and renewal eligibility.
- Added inline sections for inclusions/description, usage limits, terms, privacy, medical safety, and payment/refund policy.
- Reworked the purchase CTA while preserving Telegram Stars and the existing purchase flow.
- No plan names, prices, features, or usage quotas have been invented. Unconfigured prices/limits remain clearly marked as not configured, and purchase remains disabled until the actual owner plan configuration enables it.
- Existing activation-code behavior remains intact.

### Interaction and accessibility refinements
- Consistent touch manipulation and finger-sized controls for navigation, buttons, links, summaries, and dropdown options.
- More consistent pressed, focus-visible, disabled, and hover states across pages.
- Dropdowns support a searchable option list where useful, including timezone selection.
- RTL/LTR, reduced-motion, and responsive styling retained.

## Explicitly unchanged
- No Backend handlers, endpoints, billing logic, Telegram Stars logic, database schema, or database records were changed.
- No prices, plan activation state, usage quotas, or premium entitlements were changed.
- No owner private configuration was included or changed.
- No project version bump, Git commit, push, cloud deployment, or migration was performed.

## Validation performed in the build workspace
- `npm test`: 4 passed, 0 failed.
- TypeScript TSX transpilation: 0 syntax diagnostics.
- CSS parsing: 0 parse errors.
- Source inspection: 0 native `<select>` elements in `App.tsx` and 0 references to the removed drawer in `App.tsx`.
- Production Vite build was not verifiable in this workspace because the Vite executable is unavailable here. Run `npm run build` in the user's Termux project before any deployment.
