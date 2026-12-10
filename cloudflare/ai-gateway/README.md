# RxORA AI Gateway — Phase 3.13.0

The Cloudflare Worker provides owner-only model administration and an authenticated, consent-gated general-education chat endpoint. It does not make clinical decisions and does not connect to uploaded PDFs or a verified medication catalogue.

## Security and identity

- Every owner route verifies raw Telegram Mini App `initData` using Telegram's third-party Ed25519 signature, numeric `TELEGRAM_BOT_ID`, and a maximum `auth_date` age of six hours.
- `/chat` verifies the same Telegram identity but does not require the user to be an owner.
- Owner IDs come only from the Cloudflare Worker secret `OWNER_TELEGRAM_IDS`; usernames and browser-supplied identity fields are not trusted.
- The Worker uses fixed HTTPS provider URLs, rejects redirects, bounds request/response sizes, and never returns provider API keys or encrypted key material.
- API keys are encrypted inside the Worker using AES-256-GCM and the Cloudflare secret `VAULT_ENCRYPTION_KEY` before they are stored in the SQLite-backed Durable Object.

## Free-first policy

- Free is determined server-side only for OpenRouter `openrouter/free` and OpenRouter model IDs ending in `:free`.
- All other provider/model combinations are treated as paid/unknown.
- Paid models are blocked by default. The owner must explicitly enable paid access, test the model, and manually choose it as the default. Disabling paid access deactivates paid records and clears a paid default.
- Paid models are never automatic fallbacks. If a manually selected paid primary is enabled and fails, only tested, active free models may be tried afterward.
- The default recommended free route is `openrouter/free`; add a separate `:free` model for fallback.

## Automatic fallback and request limits

- Candidates must be active and have a successful connectivity test within the previous 24 hours.
- Fallback occurs for HTTP 408, 425, 429, 5xx, network/timeouts, and malformed or empty responses. A single chat request tries at most three candidates (the selected primary plus up to two fallbacks). It does not retry authentication, permission, or configuration errors.
- RxORA limits chat to 5 prompts per Telegram user per UTC day and provider attempts to 40/day and 12/minute across both chat and connection probes. A fallback attempt consumes another provider-attempt slot.
- OpenRouter free variants are subject to OpenRouter's own limits. Requests made with the same API key outside RxORA also consume the provider quota.

## Storage

- The registry and daily counters are stored in one SQLite-backed Durable Object (`AIRegistry`). Registry writes use revision checks within `transactionSync()`.
- No Workers KV namespace is required. Wrangler declares `AIRegistry` using the `new_sqlite_classes` migration.
- Do not apply this migration if a previous Phase 3.12 deployment has live model records that have not been exported/backed up. The Phase 3.13 installer refuses a real KV namespace ID to avoid silently discarding that data.

## Privacy and clinical limitations

- The Mini App requires explicit, versioned acknowledgement before sending a chat message to OpenRouter and its selected upstream model provider. The active privacy policy version is `2026-12-10-v1`.
- Immediately before the first upstream request, the Worker stores only the verified Telegram numeric account ID as the consent-record key, the policy version, and a server-generated UTC acceptance timestamp in the SQLite-backed Durable Object. RxORA does not persist chat messages or message history.
- `POST /chat/consent/revoke` deletes the caller's consent metadata. The Mini App invokes this route when the consent checkbox is unchecked. Each chat request still requires a current explicit acknowledgement; a stored record alone does not authorize chat.
- The upstream provider may process or retain requests under its own current terms.
- Users must not submit patient names, contact details, patient identifiers, prescription photographs, or patient records.
- The assistant is for general educational information only. It must not diagnose, prescribe, select treatment, determine individualized doses, or claim a verified interaction check. A conservative pattern guard scans every user-authored turn, but it is not a clinical-grade classifier and cannot identify every unsafe request. Browser-supplied assistant turns are not forwarded upstream.
- The Worker has no access to the uploaded PDF references or verified RxORA medicine catalogue. It must not invent citations or imply that it consulted those sources.

## Worker routes

- `GET /health` — reports gateway configuration separately from chat readiness. `userChatEnabled` is true only when an allowed, active model has passed a connectivity test within 24 hours.
- `POST /chat` — Telegram-authenticated general educational chat; requires `{ "consent": { "accepted": true, "policyVersion": "2026-12-10-v1" }, "messages": [...] }`. Only user-authored turns are forwarded upstream.
- `POST /chat/consent/revoke` — Telegram-authenticated deletion of the caller's stored consent metadata.
- `POST /owner/models/list` — owner-only model metadata; never returns API keys or ciphertext.
- `POST /owner/models/save` — add a provider/model and encrypt its API key.
- `POST /owner/models/test` — fixed synthetic probe (`RXORA_OK`), subject to global provider-attempt limits.
- `POST /owner/models/default` — set the tested default.
- `POST /owner/models/clear-default` — clear the default.
- `POST /owner/models/toggle` — enable/disable an eligible tested model.
- `POST /owner/models/delete` — remove a model and its encrypted key.
- `POST /owner/policy/paid` — owner-only manual paid-model policy switch.

## Deployment prerequisites

Set numeric `TELEGRAM_BOT_ID` and exact HTTPS `APP_ORIGIN` in `wrangler.jsonc`. `secrets.required` declares `OWNER_TELEGRAM_IDS` and `VAULT_ENCRYPTION_KEY`; configure both as Cloudflare Worker secrets. Wrangler validates their presence during deployment. Configure GitHub Actions secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. The manual GitHub Actions workflow runs tests and `wrangler deploy --dry-run` before deployment. After Worker deployment, set `window.RXORA_AI_GATEWAY_URL` in the Mini App's public runtime config and separately release the Mini App through TgCloud after reviewing its status and diff.

No deployment, Git commit/push, TgCloud push, or TgCloud schema migration is performed by the source patch installer.
