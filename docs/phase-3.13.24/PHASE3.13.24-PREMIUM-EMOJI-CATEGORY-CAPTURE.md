# Phase 3.13.24 — Premium Emoji category capture correction

Date: 2026-12-14

Status: Small, isolated bot-handler correction with regression coverage.

## 1. Issue

The documented owner workflow allows replying to a message containing Premium custom emoji and sending `/emoji_add #scan` to store the custom emoji under the `scan` category.

The capture helper previously selected the replied-to message as the only category source. As a result, a tag present on the `/emoji_add` command could be ignored when the replied-to source message had no tag or had a different tag.

## 2. Resolution

The capture helper now uses the existing `getEmojiLabel(commandMessage, sourceMessage)` utility.

Resolution order:
1. First recognized category tag on the explicit `/emoji_add` command message.
2. First recognized category tag on the replied-to source message.
3. `general` when neither message contains a recognized category.

The existing valid category set remains unchanged:
`general`, `brand`, `app`, `scan`, `drug`, `premium`, `reminder`, `privacy`, `support`, `success`, `warning`, `admin`.

## 3. Security and persistence boundary

- The command remains restricted to private chats from the configured owner Telegram ID.
- The source custom emoji identifiers still come only from Telegram's custom-emoji message entities.
- No user-supplied label becomes an arbitrary database value; the shared helper accepts only the fixed category set.
- Existing Premium Emoji asset records and fallback behavior are unchanged.
- No schema, DB migration, secret, credential, privilege or deployment changes are part of this phase.

## 4. Regression coverage

Tests verify that:
- a category written on the command wins over a different category on the replied-to message;
- a category on the replied-to message is used when the command has no explicit category;
- no category results in the existing `general` fallback.

The owner-facing capture prompt and command-failure copy are localized in Arabic and English.

## 5. Validation

The existing repository CI workflow will run:
- `npm ci`;
- `npm test`;
- `npm run build`;
- AI Gateway tests;
- pinned Wrangler dry-run.

No production deployment, database migration or live data mutation is part of this PR.
