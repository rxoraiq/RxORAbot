# RxORA V2.4 — Phase 2.6
## Floating dropdown overlays and support-code request

### Dropdown behavior
- Dropdown option lists now render in an app-level React portal as anchored overlays instead of expanding page layout.
- Menus are positioned relative to their trigger and remain anchored during page scrolling and viewport resizing.
- Menus automatically open above the trigger when there is insufficient space below it; otherwise they open below.
- Outside pointer interaction closes the menu. Escape closes it and restores focus to its trigger.
- Searchable time-zone selection, selected-option indicators, RTL, and the Light/Dark/Black themes remain supported.
- Dropdown panels inherit the active theme and layer above the bottom navigation and page content.

### Premium support request
- Added a “Do not have an activation code?” support CTA beside activation-code entry.
- The CTA opens the configured Telegram support chat with a prefilled draft containing selected plan name and slug, duration, current listed Stars price, plan availability, Telegram account ID, Telegram username, and current subscription summary.
- The user reviews and manually sends the message; nothing is sent automatically.
- Clarifies that support-issued codes are eligibility-based for complimentary, beta, goodwill, or service-recovery access and are not an alternative payment method for Telegram digital services.
- No plan price, entitlement, code, or usage quota is invented.

### Scope
- Frontend-only: `miniapp/src/App.tsx` and `miniapp/src/styles.css`.
- No backend endpoints, database schema, payment processing, owner configuration, or private configuration changed.
- No deployment, migration, Git commit, or push performed.
