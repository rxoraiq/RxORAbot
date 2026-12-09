# Project milestone status — V2 infrastructure foundation

## Included in this repository
- Telegram Serverless-native project structure.
- TgCloud CLI pinned to 0.3.0 in package.json.
- Mini App build output configured as `dist`.
- Native per-bot SQLite schema.
- Basic bilingual bot message and callback handlers.
- Verified-context Mini App endpoints for profile, consent, dashboard, reminders and deletion.
- Background reminder dispatcher scaffold (disabled in project config until explicitly enabled).
- Termux/GitHub workflow documentation.
- Optional Cloudflare R2 architecture notes and commands.
- GitHub build and manual deployment workflows.

## Not yet connected or production-ready
- No remote GitHub repository has been created by this ZIP.
- No Telegram bot has been linked; user must use BotFather and `npx tgcloud login`.
- No TgCloud deployment has been run from the user's account.
- Cloudflare R2 bucket has not been created or connected.
- OCR/AI provider credentials and integration are not enabled.
- Drug reference/interactions provider is not integrated.
- Reminder schedule is disabled; delivery reliability and timezone behavior need testing.
- Legal privacy notice, DPIA, EU MDR assessment and clinical validation are outstanding.

## Identity update (2.1.0)
- Bot username configured as `@RxORAgent`.
- Owner authorization uses the configured numeric Telegram ID from local git-ignored `tgcloud/lib/private-config.js`.
- Support `@Farmosia` is a contact-only link, never an admin role.
- Owner-only `/admin` and `getAdminOverview` expose aggregate counts only.
- No database schema changes are introduced by this update.
