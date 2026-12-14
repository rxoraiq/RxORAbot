# RxORA AI — V2.3.1 Phase 1 Stability & UX Update

**Brand line:** Understand Every Prescription.

This package is an overlay update for the existing RxORA V2.3 Telegram Serverless project. The V2.3 deployment and database are already present in the user's Telegram Serverless app. V2.3.1 Phase 1 focuses only on stability, account preferences, bot conversation behavior, support identity, Mini App interface states and local file-preview handling.

## Project identity
- Bot: `@RxORAgent`
- Mini App: `https://app9244204074.tgcloud.ai/`
- Telegram Serverless app: `app9244204074`
- Owner authorization: numeric Telegram ID held only in the local git-ignored `tgcloud/lib/private-config.js`
- Official support: `@Farmosia`
- WhatsApp: `+964 780 641 2684`
- Brand colors: `#3B82F6`, `#06B6D4`, `#8B5CF6`, `#F8FAFC`

## Phase 1 changes
- Centralizes support username and WhatsApp URL in public server configuration; `@Farmosia` is the canonical support contact.
- Separates `/start` and `/menu`; avoids sending a generic error for emoji-only, sticker and non-text messages; keeps unknown-text responses concise and private-chat only.
- Makes owner Premium-emoji capture failures recoverable without cascading into the generic message handler.
- Keeps `/admin` response focused, localizes its summary and links to the Mini App owner console instead of resending the full bot keyboard.
- Suppresses repeated successful-payment confirmations when Telegram redelivers an already-applied payment event.
- Adds validated `savePreferences` endpoint for `ar`/`en` language and IANA time-zone settings, scoped to the verified Telegram user ID.
- Refreshes stored display name and username while preserving app-selected language and time zone.
- Returns an optional Telegram profile photo URL for display only; no profile image file is copied into RxORA storage.
- Hides numeric Telegram ID in the profile until the user explicitly copies it.
- Uses only profile data returned by the server-verified Telegram session; `initDataUnsafe` is not used for profile identity or photo URLs.
- Shows both canonical Telegram and WhatsApp support contacts in the profile and settings.
- Uses actual Telegram fullscreen change/failure events, adds an explicit bootstrap retry screen and avoids React Strict Mode duplicate initialization.
- Removes the false unread notification indicator and inactive notification filters until a live feed exists.
- Keeps the AI assistant clearly unavailable until an AI provider is connected.
- Updates the Terms/Privacy acknowledgement bundle to `2026-12-09-v3` and discloses optional Telegram profile-photo display in both language versions.
- Improves local prescription file preview validation (allowed image/PDF types, generic MIME fallback, zero-byte files, 20 MB per file, up to 10 files and duplicate selection checks). Images preview locally and PDFs can be opened locally for preview. Files remain on-device; no upload or OCR is performed.
- Corrects support references in documentation and legal pages.

## Intentionally out of scope
This phase does not connect an AI provider, OCR, secure file upload/storage, medication reference data, drug interactions, therapeutic alternatives, live medicine prices, clinical contraindication checking, dose recommendations or live medication reminders. The arithmetic calculator remains an arithmetic-only tool and is not a clinical validator.

## Deployment state
- Existing production version confirmed by the user's Telegram Serverless output: V2.3, local revision 3, schema migrated, webhook synchronized.
- This V2.3.1 Phase 1 working copy has **not** been deployed or pushed to the user's GitHub repository from this workspace.
- No database schema change is intended in this phase. The new `savePreferences` endpoint updates existing `users.language` and `users.timezone` columns. If `tgcloud diff` shows schema changes, stop and review them; do not migrate automatically.

## Apply the update
See `docs/TERMUX-GITHUB.md` and `docs/PHASE1-VALIDATION.md`. Preserve `.git`, `.tgcloud` credentials, the actual ignored `tgcloud/lib/private-config.js`, owner ID and existing Telegram Serverless connection. Never commit secrets or patient data.

## Phase 3 — Batch 1 calculation core
The first Phase 3 batch adds the deterministic arithmetic module and bilingual workspace documented in `docs/PHASE3-BATCH1-MEDICAL-CALCULATION-CORE.md`. It includes dose arithmetic from an already-prescribed amount, mass/volume unit conversion, basic IV rate conversions, general dilution math, and session-only calculation reports. These are arithmetic helpers only; no drug-specific dose recommendation, drug reconstitution protocol, compatibility check, or clinical validation is provided.


## Local browser preview (no Telegram login)

For local UI inspection only, the app automatically enables a clearly labelled synthetic demo profile on `localhost` / `127.0.0.1` when Telegram has not provided authenticated `initData` and the Serverless bridge. It never enables this fallback on the hosted TgCloud origin. Payments, subscription changes, activation-code redemption, account deletion and owner operations are disabled in demo mode. See `docs/LOCAL-DEMO-MODE.md`.

## Phase 3 — Batch 2 (Input & Review UX)
- Numeric calculator fields use the RxORA in-app keypad by default, with decimal/integer handling, clear/backspace, Done and an optional device-keyboard fallback.
- Patient & Medication Review is available as a session-only workspace. Do not enter real patient identifiers or health information during local preview.
- Clinical verification is intentionally marked not performed until a trusted, licensed clinical drug reference source is selected and reviewed.
- See `PHASE3.2-CHANGELOG.md` and `docs/PHASE3-BATCH2-APPLY-TERMUX.md` for details and application instructions.


## Phase 3.13.27 — Reminder organizer (reviewed, not deployed)
The reminder screen now supports a bilingual personal organizer, verified-account listing, optional revocable health-data consent, validated scheduling metadata and safe cancellation of pending entries. Consent withdrawal cancels pending reminders and the dispatcher checks consent before delivery. Automatic Telegram delivery remains disabled; the organizer must not be used as a medication alarm or emergency service. See `PHASE3.13.27-CHANGELOG.md` and `docs/PROJECT-STATUS.md`.

The Terms/Privacy acknowledgement bundle is now `2026-12-14-v1`. Existing users must review the updated notices. No schema migration, deployment, webhook change or schedule activation is included.
