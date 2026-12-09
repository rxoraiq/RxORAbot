# RxORA V2.3.1 — Phase 1 Stability & UX

## Fixes
- Canonical support contact is `@Farmosia`, with WhatsApp `+964 780 641 2684`; both are exposed from a central server-side public configuration.
- `/start` and `/menu` are separated. Emoji-only and non-text updates no longer receive the generic “unknown request” response. Unknown text is answered concisely only in private chats.
- Owner Premium emoji capture errors are handled without falling through to generic message handling.
- `/admin` now returns a focused owner summary and an app link rather than reprinting the main menu.
- `/privacy`, `/terms` and `/help` now return relevant content/links without the wrong document URL.
- First-time user creation tolerates concurrent bot/Mini App requests for the same Telegram account.

## Account and preferences
- User display name and username are refreshed from Telegram while selected language/time-zone preferences are preserved.
- Added `savePreferences` endpoint for supported interface language and IANA time zone, scoped to the verified Telegram identity and the existing `users` table.
- Mini App profile can display Telegram's optional profile photo URL when available; the image itself is not copied into RxORA storage.
- Numeric Telegram ID is hidden until explicitly copied by the user.
- Language changes are persisted to the backend and are used by subsequent bot messages.

## Mini App UX and safety states
- Fullscreen UI follows Telegram fullscreen change/failure events.
- Prevents React Strict Mode from triggering competing first-load requests.
- Adds a clear retry screen for account/bootstrap failures and a final confirmation screen after the user requests data deletion.
- Removes false unread-notification indicator and interactive placeholder filters until a live feed exists.
- Replaces status checkmarks that could imply drug-data verification with pending-state indicators.
- AI, clinical database and reminder screens remain clearly unavailable until their providers are connected.
- File intake validates local image/PDF selections, MIME/extension fallbacks, zero-byte files, file size, selection count and duplicates. Files remain local; there is no upload/OCR in this phase.
- Adds visible focus states and active navigation indication.

## Schema and deployment
- No database schema changes are intended.
- `savePreferences` updates existing `users.language` and `users.timezone` columns.
- Do not run `tgcloud migrate` for this release unless a separately reviewed diff unexpectedly identifies a required schema change.

## Not part of this phase
AI provider integration, OCR, secure prescription upload, drug reference data, interactions, alternatives, prices, clinical dose rules and reminder delivery remain out of scope.


## Privacy notice update
- Updated the optional Telegram profile-photo URL disclosure in Arabic and English.
- Bumped the acknowledgement policy version to `2026-12-09-v3` so existing users review the updated notice again.
