# Phase 3.13.24 changelog

Date: 2026-12-14

## Premium Emoji category capture

- Fixed `/emoji_add #category` so a category tag on the command message is used when capturing Premium emoji from a replied-to source message.
- The explicit command tag now takes precedence over a category tag on the source message.
- Preserved the existing `general` fallback when neither message includes a recognized tag.
- Reused the existing pure `getEmojiLabel` helper rather than maintaining a second category parser.
- Added regression tests for command-tag precedence and source-message fallback.
- Localized the owner-facing capture prompt and command failure message in Arabic and English.

## Scope and safety

- Existing owner-only checks remain unchanged; capture still requires the configured numeric owner Telegram ID.
- No database schema, table, column, migration or stored credential changes.
- No Premium Emoji permissions or Telegram sending capability assumptions changed.
- No production deployment or database writes were performed.
