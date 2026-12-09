# Telegram Serverless and TgCloud CLI setup

## A. Enable Serverless
1. Open `@BotFather`.
2. Select the RxORA bot.
3. Open **Serverless** and enable it.
4. Open **Serverless → CLI Access → Access token**.
5. Copy this token privately. It is separate from the Telegram Bot API token.

## B. Link Termux to the bot
From the repository root:
```bash
npx tgcloud login
```
The CLI stores local credentials under `.tgcloud/credentials`. The `.tgcloud/` directory is ignored by Git. Never paste the token into chat or source code.

## C. Check, build and deploy
```bash
npm install
npm run build
npx tgcloud status
npx tgcloud diff
npm run deploy
```
The first deploy prints the Telegram-hosted Mini App URL. Copy the exact URL printed by TgCloud.

## D. Apply database schema
The code deploy and the database migration are intentionally separate:
```bash
npx tgcloud migrate
npx tgcloud status
```
Review migration warnings individually. Never use an automatic destructive migration option without reviewing the proposed change.

## E. Configure the Mini App
Use the exact `https://app<app_id>.tgcloud.ai/` URL printed by the CLI in the bot's Main Mini App/menu settings in BotFather.

## F. Useful CLI commands
```bash
npx tgcloud status
npx tgcloud diff
npx tgcloud run handlers/message '{ chat: { id: 123 }, from: { id: 123, language_code: "en" }, text: "/start" }'
npx tgcloud run endpoints/getProfile '{}' --ctx '{ initData: { user: { id: 123, first_name: "Test", language_code: "en" } } }'
npx tgcloud tasks
npx tgcloud webhook
```
`run` is a test harness; its supplied context is not verified by Telegram. Real Mini App endpoints receive platform-verified `ctx.initData`.
