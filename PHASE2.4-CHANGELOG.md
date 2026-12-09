# RxORA V2.4 — Phase 2.4

## Notification inbox and dropdown consistency

- Reworked the Notifications page into a structured inbox state with an explicit service-status label.
- Added Arabic and English copy that clearly states the live notification feed is not connected.
- Kept the empty state honest: no sample, placeholder, or fabricated notifications are shown.
- Unified native select control sizing, focus, hover, disabled, and RTL styling across the app while preserving native keyboard and platform selection behavior.
- No backend endpoints, database schema, billing, Telegram payment, or owner configuration were changed.

## Validation in the preparation environment

- `npm test`: 4 tests passed.
- Production build could not be run in this preparation environment because the local `vite` executable is absent from the mounted `node_modules` tree. Run `npm run build` in Termux after applying the patch.
