# RxORA AI Gateway — Phase 3.13.0

The Cloudflare Worker provides owner-only model administration and an authenticated, consent-gated general-education chat endpoint. It does not make clinical decisions and does not connect to uploaded PDFs or a verified medication catalogue.

## Security and identity

- Every owner route verifies raw Telegram Mini App `initData` using Telegram's third-party Ed25519 signature, numeric `TELEGRAM_BOT_ID`, and a maximum `auth_date` age of six hours.
- `/chat` verifies the same Telegram identity but does not require the user to be an owner.
- Owner IDs come only from the Cloudflare Worker secret `OWNER_TELEGRAM_IDS`; usernames and browser-supplied identity fields are not trusted.
- The Worker uses fixed HTTPS provider URLs, rejects redirects, bounds request/response sizes, and never returns provider API keys or encrypted key material.
- API keys are encrypted inside the Worker using AES-256-GCM and the Cloudflare secret `VAULT_ENCRYPTION_KEY` before they are stored in the SQLite-backed Durable Object.
- ProviderConnection and ProviderPrincipal owner routes also require the dedicated `PROVIDER_FINGERPRINT_KEYRING` Worker secret. It uses versioned HMAC-SHA-256 and must remain independent from `VAULT_ENCRYPTION_KEY`; raw key material is never returned or logged.

## Free-first policy

- Free is determined server-side only for OpenRouter `openrouter/free` and OpenRouter model IDs ending in `:free`.
- All other provider/model combinations are treated as paid/unknown because RxORA cannot verify each provider account's billing tier. A provider may offer a free plan while charging on other plans or after usage limits.
- Paid/unknown models are blocked by default. The owner must explicitly enable them before testing or activation. Disabling this policy deactivates paid/unknown records, clears a paid/unknown default, and disables paid/unknown fallback.
- Paid/unknown models are never automatic fallbacks unless the owner separately enables the explicit paid/unknown fallback policy. Both switches must be enabled; eligible models must be active and have passed a connectivity test within the previous 24 hours.
- The default recommended free route is `openrouter/free`; add another tested OpenRouter `:free` model or a separately approved provider as fallback.
- The Groq preset uses `openai/gpt-oss-20b`. Model IDs change over time; verify them against Groq's current model catalogue before saving.

## Additional free-capable providers

- OpenRouter provides the dynamic openrouter/free router and a changing :free catalog. The owner UI offers selected chat-capable presets: Gemma 4 26B/31B, ERNIE 5.5 Flash Preview, Muse Ember 1.1, Nemotron 3.5 Super VL/Lightning, Flint 1.1, GPT-OSS 20B, Ling 3.0 Tiny, and Nemotron 3 Nano 30B A3B. Free variants are limited to 20 requests/minute and 50/day on the standard free tier; failed attempts can count toward the daily cap. Non-chat models such as embeddings, rerankers, decision endpoints, and models requiring another API format are intentionally not registered as chat models.
- Z.AI uses the fixed OpenAI-compatible endpoint https://api.z.ai/api/paas/v4. Its current pricing lists GLM-4.7-Flash and GLM-4.5-Flash at $0/token. Account-side usage restrictions may still apply; monitor the provider Usage page.
- Cloudflare Workers AI uses a fixed account-scoped Chat Completions endpoint. Workers Free includes 10,000 Neurons/day and requests fail after that allocation is exhausted; Workers Paid bills above the daily allocation at $0.011 per 1,000 Neurons. Current chat-capable catalog examples include GLM-4.7-Flash, Gemma 4 26B, and Qwen 3.8 27B. These use the account daily Neurons allocation; the owner must verify the account plan and keep their billing classification Paid/unknown until Free-plan eligibility is confirmed. Cloudflare presets default to Paid/unknown and must only be reclassified as Free after confirming the Workers Free plan. Configure the optional CLOUDFLARE_ACCOUNT_ID Worker secret and enter an API token limited to Workers AI: Read in the model key field. The account ID is never accepted from user-supplied model IDs or URLs.
- Free classification is per provider account and quota. Presets set the initial owner-selected tier only; re-check provider plan, pricing, and limits before activation. OpenRouter's free tier and Cloudflare's daily Neurons allocation have strict usage caps.
- Direct Gemini API is not included. Google's Gemini API terms require Paid Services for API clients made available in the EEA and prohibit using Gemini API in clinical practice or to provide medical advice; protective measures must not be bypassed. Gemma 4 is a separate open model available through OpenRouter and Cloudflare Workers AI. Hugging Face Inference Providers currently give Free users no monthly credits, while Cerebras Developer access starts with a one-time $5 promotional credit requiring a payment method and is designated for development/evaluation rather than production; neither is classified as a permanent free production provider here.

## Provider model discovery

- Together AI discovery uses its documented fixed `GET https://api.together.ai/v1/models` endpoint through the encrypted Together ProviderConnection. Its documented response is a top-level JSON array listing Together's open-source models. This is provider-global catalogue metadata, not proof that the selected connection can invoke every listed model; it therefore creates no `ConnectionModelAccess` records.
- The owner AI panel supports saving an encrypted Together ProviderConnection, selecting it, and running the owner-only model discovery route from the Mini App. The operation calls the model-list endpoint only; it does not send an inference request.
- Together model IDs, display names, declared model type and context length are normalized. The documented `pricing` object is not imported as billing evidence in this phase; no price-shaped field creates a free entitlement, plan or quota.
- Together catalogue discovery and chat inference use the same documented API host, `https://api.together.ai`, while retaining their separate fixed endpoints. This aligns the existing chat-completion base URL with Together's current OpenAI-compatibility documentation; request format, model IDs, routing policy and credentials are unchanged.
- Cloudflare account context is now stored per owner-managed ProviderConnection: the Mini App accepts a 32-character hexadecimal Account ID together with the API token, and the Worker encrypts the account ID using `VAULT_ENCRYPTION_KEY` in the connection's `providerContext.encryptedAccountId`. Owner list/save responses expose only `accountContextConfigured`; they never return the raw account ID or encrypted envelope.
- This per-connection context is not yet used by model discovery, chat, probes, or routing. The legacy Registry v2 Cloudflare chat/probe path still uses its existing global `CLOUDFLARE_ACCOUNT_ID` configuration. Do not treat the selected ProviderConnection account context as an inference-routing binding.
- Cloudflare Workers AI Model Search uses `GET /accounts/{account_id}/ai/models/search`. The current OpenAPI contract documents the normal `success/result/errors/messages` envelope and an array of generic objects for `result`, but does not define the model-item fields required by RxORA's canonical `ProviderModelDefinition`. The SDK currently types each model item as `unknown`; do not guess identifiers, display names, capabilities, lifecycle or pricing fields.
- Pagination is understood from Cloudflare's public TypeScript SDK implementation: it requests page 1, increments `page` by one, and continues while the current `result` array is non-empty; it does not depend on `result_info.total_pages`. RxORA must apply its own page, byte, record and elapsed-time bounds and return `partial` rather than claiming completion when a bound is reached before an empty page.
- A future catalog adapter must use the selected connection's encrypted account context and same-connection token, the fixed HTTPS Model Search endpoint, bounded explicit pagination, and a least-privilege token suitable for catalog metadata (Cloudflare lists `Workers AI Metadata Read` among accepted permission groups). It must not use `format=openrouter` for the canonical RxORA catalog path.
- Phase 3.13.28 adds an owner-only, read-only Model Search preview using the encrypted account-scoped ProviderConnection. It validates only the observed envelope/item shape, pages until a valid empty result or a documented safety bound, and displays a bounded sample. It does not normalize or persist model definitions because canonical `id` versus `name` semantics and provider-global versus account-private scope are still unverified. It creates no ConnectionModelAccess, inference-test, billing, free-entitlement, quota, activation, default-selection, or routing evidence. Discovery must not create `ConnectionModelAccess`, free entitlement, billing, quota, test, activation, default-selection or routing evidence.
- Z.AI dynamic model discovery remains deferred because no documented provider model-list endpoint has been verified.

## Model billing and user access

- Every newly added model has two separate owner-selected tiers. Provider billing is either Free quota verified for that provider key/project or Paid/unknown; the latter remains blocked until the owner enables paid-provider use.
- User access is either Free for all users or Premium locked. Premium models are excluded from chat until the owner enables the global Premium override. This override opens those models to everyone, not only subscribers.
- Subscriber-only Premium access is not inferred from browser values. It requires a signed server-side entitlement from the Telegram Serverless backend and is intentionally not claimed as implemented in this phase.

## Automatic fallback and request limits

- Candidates must be active and have a successful connectivity test within the previous 24 hours.
- Fallback occurs for HTTP 408, 425, 429, 5xx, network/timeouts, and malformed or empty responses. A single chat request tries at most three candidates (the selected primary plus up to two fallbacks). It does not retry authentication, permission, or configuration errors.
- After a provider returns HTTP 429, RxORA reads standard retry/rate-limit headers, stores a bounded per-model cooldown (maximum 24 hours), and skips that model until the indicated reset or a successful manual connectivity test. It never stores or displays provider error bodies or API keys.
- Candidates from a different provider are preferred over another model on the same provider. Groq applies project-specific quotas where configured, while organization-level limits remain an overall ceiling; models and projects can therefore still share organization-level limits. A 429 response and its rate-limit headers determine the active cooldown.
- RxORA limits chat to 5 prompts per Telegram user per UTC day and provider attempts to 40/day and 12/minute across both chat and connection probes. A fallback attempt consumes another provider-attempt slot.
- OpenRouter and Groq limits can include requests/day and tokens/day or minute limits. A fallback is attempted only while RxORA's own global provider-attempt budget remains available.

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
- `POST /owner/provider-connections/save|list|delete` — owner-only ProviderConnection management. Cloudflare save accepts `accountId` only for Cloudflare connections; the Worker encrypts it and returns only a configured/not-configured boolean. A new Cloudflare connection and any changed Cloudflare credential require an explicit account ID. Updating only the account context requires the owner to supply the current write-only API token again.
- `POST /owner/provider-model-definitions/discover` — owner-only provider model-catalog discovery for providers whose adapter is implemented. Cloudflare is not currently an implemented discovery adapter.

## Deployment prerequisites

Set numeric `TELEGRAM_BOT_ID` and exact HTTPS `APP_ORIGIN` in `wrangler.jsonc`. `secrets.required` declares `OWNER_TELEGRAM_IDS`, `VAULT_ENCRYPTION_KEY`, and `PROVIDER_FINGERPRINT_KEYRING`; configure all three as Cloudflare Worker secrets. The fingerprint keyring must be generated locally as a fresh 32-byte key, independent from the vault key. Generate a JSON value with:

```sh
node -e "console.log(JSON.stringify({activeKeyVersion:'v1',keys:{v1:require('node:crypto').randomBytes(32).toString('base64')}}))"
```

Then set it interactively with `npx wrangler secret put PROVIDER_FINGERPRINT_KEYRING`. Keep a secure offline backup of the keyring and retain older key versions during rotation until re-indexing is complete. Never commit the generated value or put it in GitHub Actions secrets or chat. The repository declaration and successful CI do not prove that this production secret has been provisioned; confirm runtime secret state separately before using owner ProviderConnection routes. Wrangler validates required Worker secrets during deployment. Configure GitHub Actions secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. The manual GitHub Actions workflow runs tests and `wrangler deploy --dry-run` before deployment. After Worker deployment, set `window.RXORA_AI_GATEWAY_URL` in the Mini App's public runtime config and separately release the Mini App through TgCloud after reviewing its status and diff.

No deployment, Git commit/push, TgCloud push, or TgCloud schema migration is performed by the source patch installer.
