# RxORA bot identity, owner access and support

## Public bot identity
- Bot username: `@RxORAgent`
- Telegram Mini App: `https://app9244204074.tgcloud.ai/`
- Support contact: `@Farmosia` (`https://t.me/Farmosia`)

## Owner identity
The owner is authorized by a numeric Telegram user ID provided by the project owner. The owner's username is for human reference only and must never be used for authorization because usernames can change.

To keep the numeric owner ID out of the public Git repository, create this **local-only module** in Termux. `.gitignore` excludes it from Git, while TgCloud includes it as a Serverless module during `tgcloud push`:

```bash
cat > tgcloud/lib/private-config.js <<'EOF'
export const OWNER_TELEGRAM_IDS = [123456789]; // replace with the owner Telegram numeric ID locally
export const BOT_USERNAME = 'RxORAgent';
export const SUPPORT_USERNAME = 'Farmosia';
export const MINI_APP_URL = 'https://app9244204074.tgcloud.ai/';
EOF

git check-ignore -v tgcloud/lib/private-config.js
```

The last command must show that `tgcloud/lib/private-config.js` is ignored. Do not force-add this file. TgCloud deploys JavaScript modules under `tgcloud/lib/` even though this one is ignored by Git; it must exist locally before deployment.

## Roles
- Owner (configured numeric Telegram ID): `/admin` and Mini App owner overview. Authorization checks use the numeric ID server-side.
- Support (`@Farmosia`): contact link only. Support does not get database, prescription or admin access.
- Regular users: normal bot and Mini App features subject to consent and feature readiness.

## Commands
- `/start`, `/menu`: main menu and Mini App button in private chat.
- `/app`: open the hosted Mini App.
- `/id`: show the current sender their own Telegram numeric ID.
- `/admin`: owner-only aggregate dashboard; no patient-level records are shown.
- `/support`: open the support contact.

## Deployment order
After creating the local private config:
```bash
npm run build
npx tgcloud status
npx tgcloud diff
npm run deploy
npx tgcloud webhook sync
npx tgcloud status
```
No database migration is required for these identity/role changes; no schema tables are added.
