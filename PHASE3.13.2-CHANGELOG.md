# Phase 3.13.2 — Consent and Chat Safety Hardening

## Security fixes
- Replaced boolean chat consent with a strict policy-versioned acknowledgement (`2026-12-10-v1`).
- Persisted only the Telegram account ID key, accepted policy version, and server-generated UTC acceptance timestamp in the SQLite-backed Durable Object immediately before the first upstream AI request. No chat text or message history is stored by RxORA.
- Added authenticated `POST /chat/consent/revoke`; unchecking the privacy acknowledgement removes the stored consent record.
- Scanned every user-authored turn in the supplied conversation history for common individualized-dose requests, rather than only the newest turn.
- Stopped forwarding browser-supplied assistant turns to the upstream model; they are unauthenticated client input.
- Kept paid model policy disabled by default; paid models remain excluded from automatic fallback.
- Declared `OWNER_TELEGRAM_IDS` and `VAULT_ENCRYPTION_KEY` in Wrangler `secrets.required`, so Wrangler validates required Worker secrets during deployment.

## Tests added
- Old or mismatched chat privacy policy versions are rejected.
- Earlier user turns containing individualized-dose requests are rejected.
- Browser-supplied assistant turns are not forwarded upstream.
- Consent metadata contains only policy version and server timestamp, and can be revoked.
- Existing free-only fallback, paid model gates, rate limits, registry integrity, and Telegram signature tests remain.

## Deployment impact
- No Telegram Serverless schema changes or migrations.
- No new Durable Object class or Wrangler SQLite migration.
- Adds only a top-level Wrangler `secrets.required` declaration; existing `AIRegistry` SQLite migration remains unchanged.
- No Git commit, push, Cloudflare deployment, TgCloud push, or secret creation is performed by the installer.

## Important limitations
- The dose guard is a conservative keyword-pattern safety barrier, not a medical classifier. It cannot guarantee detection of all individualized treatment requests.
- The consent record is metadata only. Upstream AI providers may independently process or retain requests under their own current terms.
- A free model does not make the hosting infrastructure or external services automatically free. Check Cloudflare plan usage and spending controls before production use.
