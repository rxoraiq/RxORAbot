# Phase 3.13.27 — Reminder Organizer, Consent and Cancellation Safety

## Included
- Connected the Mini App reminder page to the existing list/create endpoints.
- Added a bilingual reminder organizer with date/time display, loading/empty/error states, refresh and pending-item cancellation.
- Added a separate, optional, explicit health-data processing consent control for reminder entries.
- Added a verified-user `cancelMyReminder` endpoint. Cancellation is scoped by reminder ID, verified Telegram ID and `pending` status in one conditional update.
- Added server-side IANA time-zone validation, bounded reminder horizon, label length and control-character validation, and confirmation that an inserted row ID was returned.
- Hardened `listReminders` against missing/unverified Telegram identity.
- Fixed consent evaluation to use the latest record (including explicit withdrawal), with deterministic timestamp/ID ordering.
- Withdrawal of reminder consent cancels pending reminders; the dispatcher rechecks consent after claiming and before Telegram delivery.
- Updated bot reminder callback to open the Mini App with an explicit warning.
- Updated bilingual privacy and medical-safety notices and bumped the terms/privacy acknowledgement version to `2026-12-14-v1`.
- Added validation and consent-state tests.

## Safety and deployment boundaries
- Automatic reminder delivery remains disabled in `tgcloud.jsonc`.
- The organizer is not a guaranteed alert, emergency service or medication-adherence system.
- No database schema change or migration is included.
- No TgCloud push, webhook change, scheduler activation, GitHub push/PR, production deployment or paid resource provisioning was performed.
- The policy-version bump requires existing users to review and acknowledge the updated Terms/Privacy bundle again.

## Validation
- `npm test`: 327 tests passed in the reviewed workspace.
- `node --check` passed for deployed JavaScript, test and AI gateway source files.
- Vite build and TypeScript compiler could not be completed because the uploaded archive did not contain a complete dependency installation and package installation could not finish in this environment. A successful build is therefore not claimed.
