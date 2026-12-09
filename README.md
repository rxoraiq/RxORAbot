# RxORA AI — Telegram Serverless V2

**Architecture:** Telegram Serverless + TgCloud CLI 0.3.x + React/Vite Mini App + GitHub + Termux + optional Cloudflare R2.

This version is designed around Telegram's native Serverless runtime. It does **not** run FastAPI, aiogram, Docker, PostgreSQL, or a separate always-on server.

## Bot identity
- Bot: `@RxORAgent`
- Owner authorization: numeric Telegram ID stored in local-only `tgcloud/lib/private-config.js`
- Support contact: `@Farmosia` (contact-only; no admin rights)
- Hosted Mini App: `https://app9244204074.tgcloud.ai/`

Before deploying this revision, create the ignored private config exactly as documented in `docs/OWNER-AND-SUPPORT.md`. Do not force-add it to Git.

## Main components
- `tgcloud/handlers/`: Telegram update handlers.
- `tgcloud/endpoints/`: authenticated Mini App backend functions.
- `tgcloud/tasks/`: asynchronous and scheduled work.
- `tgcloud/lib/`: shared serverless modules.
- `tgcloud/schema.js`: Telegram built-in SQLite database schema.
- `miniapp/`: bilingual React/Vite UI, built to `dist/` and hosted by Telegram Serverless.
- `cloudflare/`: R2 architecture and secure file-storage setup notes.
- `.github/workflows/`: build checks and optional deployment workflow.

## Important status
This repository is the **infrastructure foundation**. It has a working project layout and serverless modules, but it does not claim that a real bot is connected or deployed. BotFather setup and CLI login are required. The prescription OCR/AI provider is deliberately not activated until a secure server-side secret arrangement and clinical validation path are configured.

## GitHub target
The supplied target is `https://github.com/rxoraiq/RxORAbot.git` (existing empty repository on `main`). It is currently public; consider changing it to private before pushing project source.

## Selected GitHub repository
Use the existing repository: https://github.com/rxoraiq/RxORAbot.git
It currently appears public and empty. Change it to Private before adding operational secrets, user data or health-data test material. The GitHub connector can inspect repository metadata but its current authorization rejected file writes; push the ZIP contents from Termux using `docs/TERMUX-GITHUB.md`.

## Requirements
- Termux on Android (or another terminal).
- Node.js 18+ and npm.
- Git.
- GitHub account and `gh` CLI (optional but recommended).
- A Telegram bot created with `@BotFather`.
- Telegram Serverless enabled for that bot.
- The separate Telegram Serverless **CLI Access token** from BotFather.

## Quick start on Termux
```bash
pkg update -y && pkg upgrade -y
pkg install nodejs-lts git gh openssh unzip -y

# Extract the downloaded ZIP, then enter the project directory.
cd ~/RxORA-Telegram-Serverless-V2

npm install
npm run build

# Create/connect the GitHub repository (keep it PRIVATE).
git init
git add .
git commit -m "Initial RxORA Telegram Serverless V2"
gh auth login
gh repo create RxORA-Telegram --private --source=. --remote=origin --push

# In @BotFather: select your bot > Serverless > Enable.
# Then: Serverless > CLI Access > Access token.
# This is NOT the normal Bot API token.
npx tgcloud login

# Compare local files with the Telegram cloud, then deploy.
npx tgcloud status
npm run deploy

# Review and apply the database migration separately.
npx tgcloud migrate
npx tgcloud status
```

If `nodejs-lts` is unavailable in your Termux repository, use `pkg install nodejs`. The TgCloud CLI requires Node.js 18 or newer.

## Mini App hosting
The Vite build output is `dist/`. `npm run deploy` builds first and then runs `tgcloud push`. The first full deployment prints the Telegram-hosted Mini App URL (`https://app<app_id>.tgcloud.ai/`). Use the exact URL printed by the CLI when configuring the Main Mini App/menu button in BotFather.

## Storage design
- **Built-in SQLite database:** durable structured records (users, consent versions, prescription metadata/results, reminders).
- **Telegram KV:** small durable JSON values accessed by key (dialog state, small preferences).
- **Telegram Cache:** temporary values, locks and rate limits; do not treat as permanent storage.
- **Telegram file references:** store `file_id` only temporarily when needed; do not mistake it for an app-owned file archive.
- **Cloudflare R2:** optional private object storage for actual image/PDF bytes after a secure upload gateway, explicit consent and deletion lifecycle are implemented.

Never store secrets in GitHub, frontend source, README files, screenshots, chat messages, or committed `.env` files.

## Current limitations (intentional)
- Prescription upload/OCR is not activated in this infrastructure milestone.
- Drug search is not connected to a real medicine reference database.
- Reminder tables and scheduled task scaffold are present; timing and delivery must be validated before anyone relies on reminders.
- R2 bucket provisioning is documented, but no R2 upload gateway is deployed by this starter.
- The app includes a consent-first shell, but the final legal privacy notice and GDPR/EU MDR assessment are still required before real health data.

Read `docs/` before connecting services or using real patient data.
