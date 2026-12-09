# RxORA V2.3.1 Phase 1 validation checklist

Run this checklist after applying the update and deploying it from the user's Termux/TgCloud account. Use a test Telegram account and non-sensitive dummy files only.

## Bot behavior
- [ ] `/start` sends one welcome response and one main menu.
- [ ] `/menu` shows the menu without repeating the welcome disclaimer.
- [ ] `/app` opens the Mini App.
- [ ] `/support` opens `https://t.me/Farmosia`.
- [ ] `/paysupport` gives payment guidance and links to `@Farmosia`.
- [ ] `/admin` is owner-only and does not resend the whole main menu.
- [ ] An emoji-only message does not trigger a generic error reply.
- [ ] Sticker, voice and other unsupported non-text messages do not trigger a generic error reply.
- [ ] An unknown plain-text message in a private chat receives one concise help response.
- [ ] Unknown text in a group is ignored.
- [ ] Owner-only Premium emoji capture does not answer as if it were a normal unknown message.

## Mini App account and preferences
- [ ] The user name and username update when the Telegram profile changes.
- [ ] A Telegram profile photo is displayed only when Telegram supplies a usable HTTPS photo URL; a fallback avatar appears otherwise.
- [ ] Numeric Telegram ID is not shown until the user explicitly copies it.
- [ ] Changing Arabic/English persists in the existing user record and is reflected in the next bot interaction.
- [ ] Changing the IANA time zone persists and dates use that zone.
- [ ] “Use device time zone” applies the browser/device time zone only after the user selects it.
- [ ] Dark/light theme persists locally.
- [ ] Fullscreen status follows Telegram `fullscreenChanged`; a failed request shows a message instead of leaving a false ON state.
- [ ] Drawer fits small screens, scrolls where necessary and responds to Telegram BackButton.

## Truthful unavailable states
- [ ] No unread notification dot is shown without a connected notification feed.
- [ ] Notification page clearly says there is no live feed; placeholder categories are not actionable filters.
- [ ] AI chat controls remain disabled and state the provider is not connected.
- [ ] Clinical interactions, alternatives and prices are clearly unavailable until a verified data source is connected.
- [ ] Reminder screen states that reminder delivery is not active.

## Local prescription file selection
- [ ] Camera picker accepts image formats only.
- [ ] Device picker accepts JPG/JPEG, PNG, WEBP and PDF.
- [ ] Invalid, zero-byte, over-20-MB and excess files are rejected with a clear message.
- [ ] A maximum of 10 files is allowed; duplicate selections are skipped.
- [ ] Image/PDF previews are local only and each item can be removed.
- [ ] UI never implies that files have been uploaded or OCR processed.

## Deployment integrity
- [ ] `npm run build` succeeds.
- [ ] `npx tgcloud status` reports webhook and static assets in sync.
- [ ] `npx tgcloud diff` reports no pending changes after deployment.
- [ ] `tgcloud/schema.js` has not changed in this phase; no migration is run.
- [ ] `tgcloud/lib/private-config.js` remains ignored by Git and is not in the staged file list.
- [ ] Source is committed to the Private GitHub repository only after reviewing staged paths.
