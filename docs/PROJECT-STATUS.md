# RxORA project status — V2.3.1 Phase 1

## Confirmed existing deployment
- Bot: `@RxORAgent`.
- Mini App: `https://app9244204074.tgcloud.ai/`.
- Telegram Serverless app: `app9244204074`.
- The user confirmed that V2.3 deployed successfully: 31 server/static changes uploaded, 18 static files up to date, webhook synchronized for `message`, `callback_query`, `pre_checkout_query` and `subscription`, and five new database tables migrated.
- The user's later `npx tgcloud status` reported webhook in sync, working directory clean, static up to date and `npx tgcloud diff` reported no pending changes.

## V2.3.1 Phase 1 working-copy changes
- Correct official support identity and central public support/WhatsApp configuration.
- Bot `/start` and `/menu` behavior; ignore emoji-only/non-text messages; no generic reply flood in groups.
- More resilient owner Premium emoji capture and a focused `/admin` response.
- New `savePreferences` endpoint using only the verified `ctx.initData.user.id`; existing DB columns only, no schema migration intended.
- User metadata refresh without overwriting app-selected language/time-zone preferences.
- Optional Telegram profile photo display; profile ID hidden by default.
- Telegram fullscreen state events and safer initialization/error handling.
- Honest no-feed notification and AI-provider states.
- Local-only image/PDF preview validation.

## Deliberately not connected in Phase 1
- AI provider and actual AI answers.
- OCR and secure prescription upload/storage.
- Medication knowledge source, interactions, alternatives, contraindications, special-population rules and live prices.
- Reminder delivery and scheduled notification feed.

## Deployment and database safeguards
- V2.3.1 has not been deployed from this workspace.
- It is an overlay update; do not replace `.git`, `.tgcloud` credentials or the real ignored owner configuration.
- No schema migration is expected. Review `npx tgcloud diff` after applying the ZIP. If it reports a schema change, stop and inspect before continuing. Do not run `tgcloud migrate` for this phase unless a separately reviewed schema change requires it.
- Run build, deploy, webhook sync and status checks from the user's Termux project. Push the reviewed source changes to the existing Private GitHub repository after successful validation.

## Validation notes
The working copy is being checked for JavaScript syntax, TypeScript/TSX transpilation, JSON validity, stale support handles and unexpected schema changes. A full Vite build cannot be claimed until dependencies are available and `npm run build` succeeds. The update has not been live-tested in the user's Telegram client from this workspace.


## Phase 3.13.27 reviewed workspace update (14 December 2026)
- Reminder organizer UI is connected to list/create/cancel endpoints. Reminder titles should remain short and non-sensitive; do not enter patient identifiers or detailed clinical information.
- Health-data processing consent for reminder entries is separate, optional and revocable. The latest consent record controls access; withdrawal cancels pending reminders and the dispatcher rechecks consent before Telegram I/O.
- The reminder organizer stores personal entries only. Scheduled Telegram delivery remains disabled; no user should rely on RxORA for medication alerts.
- No schema changes are included. No migration, push, deployment, webhook update or scheduler activation has been performed.
- Terms/Privacy acknowledgement version is `2026-12-14-v1`; existing users must review and acknowledge the updated documents.
- Workspace tests passed (327/327) and deployed JavaScript syntax checks passed. Vite build/TypeScript validation remains pending because dependency installation could not be completed in this environment.
