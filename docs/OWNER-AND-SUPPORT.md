# RxORA bot identity, owner access and support

## Public bot identity
- Bot: `@RxORAgent`
- Mini App: `https://app9244204074.tgcloud.ai/`
- Telegram Serverless app: `app9244204074`
- Official support Telegram: `@Farmosia` — `https://t.me/Farmosia`
- WhatsApp support: `+964 780 641 2684` — `https://wa.me/9647806412684`

## Owner identity and local configuration
The owner is authorized only by a numeric Telegram ID in the local, git-ignored `tgcloud/lib/private-config.js`. A username must never be used for access control. Preserve the existing owner ID and bot username. Do not recreate the private module over an existing file.

The local-only configuration should contain these public support values:

```js
export const SUPPORT_USERNAME = 'Farmosia';
export const WHATSAPP_NUMBER = '9647806412684';
```

The actual owner ID, bot token and other secrets must remain private. Confirm the module stays ignored:

```bash
git check-ignore -v tgcloud/lib/private-config.js
```

## Roles
- Owner: authorized by numeric Telegram ID, checked on the server.
- Support: `@Farmosia`, contact-only. Support has no owner/admin role.
- Regular users: normal bot and Mini App features subject to consent and feature readiness.

## Commands
- `/start`: welcome and the main menu.
- `/menu`: show the main menu without repeating the full welcome message.
- `/app`: open the Mini App.
- `/id`: show the sender's own Telegram ID in private chat only.
- `/admin`: owner-only summary and Mini App owner-console link.
- `/plans`: open the Premium plans area.
- `/activate`: explain where to redeem a single-use account-bound code.
- `/support`: open the official support contact.
- `/paysupport`: provide payment-support guidance and the support contact.

Support does not receive database, prescription or admin access. The canonical support username is `Farmosia`; keep the same spelling in all user-facing surfaces and links.
