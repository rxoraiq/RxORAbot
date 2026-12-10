# Phase 3.13.2 — Consent, Chat History, and Deployment Secret Review

## Versioned acknowledgement
The active chat privacy acknowledgement is `2026-12-10-v1`. The Mini App sends `{ accepted: true, policyVersion }`; the Worker checks that exact version. Client-supplied timestamps are ignored. The Worker records a server-generated UTC timestamp immediately before the first upstream request.

The Durable Object stores only a key derived from the verified Telegram numeric account ID and a value containing `policyVersion` and `acceptedAt`. Chat messages and history are not stored by RxORA. The authenticated endpoint `POST /chat/consent/revoke` deletes that metadata. The checkbox uncheck action calls this endpoint. Every chat request still requires a current, explicit versioned acknowledgement; an old stored record is not by itself authorization to chat.

## Chat history guard
Every submitted message is shape-checked. The last submitted turn must be a user turn. Dose-pattern checks run across all user turns, not only the last turn. Assistant turns provided by the browser are discarded before forwarding. This prevents a caller from injecting arbitrary assistant history and prevents a previous dose request from slipping through when the last message is general.

The dose check is intentionally conservative and keyword-based. It can block some general discussions containing dose language and cannot detect every natural-language treatment request. It is not a substitute for clinical safety classification. The system prompt still restricts the service to general education only.

## Cloudflare secrets
`cloudflare/ai-gateway/wrangler.jsonc` declares:
- `OWNER_TELEGRAM_IDS`
- `VAULT_ENCRYPTION_KEY`

Both must be configured as Cloudflare Worker Secrets. Do not put their values in `vars`, `wrangler.jsonc`, GitHub source, `.env.example`, or this chat. The GitHub Actions deploy workflow checks the declarations, and Wrangler checks presence during deployment. `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` remain GitHub Actions secrets for the deploy job.

The numeric `TELEGRAM_BOT_ID` remains a non-secret Wrangler variable and must be the exact bot ID, not the bot token or Mini App ID. `APP_ORIGIN` must exactly match the published Telegram Mini App origin.

## Validation and release boundary
The local validator checks Worker syntax, 28 focused Worker tests (at this patch release), the full application test suite, TypeScript, Vite production build, Wrangler JSON, SQLite migration, required-secret names, and whitespace. It performs no remote deployment.

This patch adds no TgCloud database schema changes and no new Durable Object class migration. It retains the existing AIRegistry SQLite class and migration.

## Privacy caveat
Although RxORA stores no chat text, each prompt is sent to OpenRouter and whichever free upstream model OpenRouter selects. The upstream provider's terms and retention practices apply. Do not enter patient identifiers, patient records, or prescription contents.

## Free-tier and infrastructure cost notes
The OpenRouter free variants (`:free`) are currently rate limited to 20 requests/minute and 50 requests/day on a Free account; failed attempts count toward the daily limit. `openrouter/free` routes to an available free model, but capacity and model availability can change. The in-app quotas are deliberately lower than the upstream limit. See [OpenRouter free models and limits](https://openrouter.ai/collections/free-models/).

The AI model can be free while the Worker hosting still has plan limits. Cloudflare Workers Free currently allows 100,000 Worker requests/day and SQLite-backed Durable Objects, with DO quotas including 100,000 requests/day, 13,000 GB-s/day, 5 million SQLite row reads/day, and 100,000 row writes/day. Exceeding Free-tier DO limits causes further operations of that type to fail; usage does not silently convert to paid usage. Workers Paid currently has a minimum $5 USD/month account charge, with usage beyond included allowances billed separately. Review the [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) and [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/), and configure spending limits/alerts before production use. This installer does not change the Cloudflare plan.

The `secrets.required` declaration is a supported Wrangler configuration property; Wrangler validates required Worker secrets during local development and deployment. See [Wrangler configuration: required secrets](https://developers.cloudflare.com/workers/wrangler/configuration/).
