# Apply RxORA V2.3.1 Phase 1 in Termux

This is an overlay update for the existing project. It is not a fresh installation. The existing V2.3 Telegram Serverless deployment and database must be preserved.

## 1. Keep the existing project and private files

```bash
cd ~/RxORA-Telegram-Serverless-V2
```

Do not delete or replace `.git`, `.tgcloud/credentials`, `tgcloud/lib/private-config.js`, or the existing owner Telegram ID. The update archive intentionally excludes those files, as well as `node_modules`, `dist` and environment secrets.

## 2. Extract the update ZIP

Place `RxORA-V2.3.1-Phase1-Update.zip` in Android Downloads, then run:

```bash
unzip -o ~/storage/downloads/RxORA-V2.3.1-Phase1-Update.zip -d "$PWD"
```

## 3. Verify support identity and secret exclusion

```bash
grep -E "OWNER_TELEGRAM_IDS|BOT_USERNAME|SUPPORT_USERNAME|WHATSAPP_NUMBER" tgcloud/lib/private-config.js
git check-ignore -v tgcloud/lib/private-config.js
grep -Rni "Farmosia" miniapp/src tgcloud/lib/roles.js tgcloud/handlers docs/examples/private-config.example.js
```

Expected:
- `SUPPORT_USERNAME` is exactly `Farmosia` (case-sensitive spelling).
- WhatsApp is `9647806412684` if configured.
- Owner ID and bot username are unchanged.
- `git check-ignore` confirms `tgcloud/lib/private-config.js` is ignored.
- The application and shared server configuration reference the canonical `Farmosia` support account.

If the local support name is still the old spelling, change only that setting; do not recreate or overwrite the owner config:

```bash
sed -i "s/^export const SUPPORT_USERNAME = .*/export const SUPPORT_USERNAME = 'Farmosia';/" tgcloud/lib/private-config.js
```

## 4. Build and inspect before deployment

```bash
npm test
npm run build
npx tgcloud status
npx tgcloud diff
```

Review every listed change. This phase adds `tgcloud/endpoints/savePreferences.js` and updates existing handlers, account/profile logic and static Mini App files.

**No database schema migration is intended.** If `tgcloud diff` shows any change to `tgcloud/schema.js`, a new table, a removed index or another schema operation, stop and send the full diff for review. Do not run `npx tgcloud migrate` for this phase unless a separately reviewed schema change makes it necessary.

## 5. Deploy the reviewed update

Only after `npm run build` succeeds and the diff contains no unexpected schema changes:

```bash
npm run deploy
npx tgcloud webhook sync
npx tgcloud status
npx tgcloud diff
```

Expected: deployment succeeds, webhook is in sync, static files are up to date, and `tgcloud diff` reports no pending changes. If a webhook update is requested, inspect it; this update does not intentionally add a new webhook update type.

## 6. Test the bot and Mini App

Follow `docs/PHASE1-VALIDATION.md`. Test with a non-patient test account. Do not send real prescriptions, patient records or sensitive medical information; secure upload/OCR are not active.

## 7. Commit the reviewed source to GitHub

```bash
git status --short
git add .
git status --short
```

Review the staged paths. `tgcloud/lib/private-config.js`, `.tgcloud/credentials`, tokens, `.env`, private keys and patient files must not be staged. Then:

```bash
git commit -m "RxORA V2.3.1 Phase 1 stability and UX"
git push
```

Keep the repository Private. A Git push does not deploy Telegram Serverless; deployment is performed separately by `npm run deploy`.
