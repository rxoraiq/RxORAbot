# Phase 3.13 — Free AI routing, model fallback and chat

## Architecture

The model registry and daily quota state move from a single eventually consistent Workers KV value into one SQLite-backed Durable Object. Its storage transaction checks the registry revision before writing. This prevents a stale owner-console request from overwriting a newer registry update.

`AI_REGISTRY` is bound in `wrangler.jsonc`; Wrangler creates the SQLite-backed class through a `new_sqlite_classes` migration. No KV namespace is needed for the un-deployed Phase 3.12 state. If Phase 3.12 was deployed after the project state described in the development notes and live model keys were entered, do not apply this patch until those values are exported and protected.

## Free and paid policy

The server derives cost tier. It never trusts a `costTier` value sent by the browser.

- Free: OpenRouter `openrouter/free`, or an OpenRouter model ID ending in `:free`.
- Paid/unknown: every other provider/model combination.
- `allowPaidModels` starts false.
- Paid model testing, activation, and default selection are blocked until the owner explicitly enables paid access.
- Paid models are excluded from automatic fallback by default. The owner must explicitly enable paid models and separately enable paid fallbacks.
- Paid fallback is considered only when the configured default remains active, has a successful connectivity test within the previous 24 hours, and is allowed by billing and access-tier policies.
- A temporary cooldown skips the default for that request but does not revoke the owner's explicit paid-fallback opt-in. An eligible paid fallback may run instead.
- If the default is inactive, its test has expired or failed, or its Premium access is locked, paid fallbacks are not selected.

## Fallback behavior

Candidates must be active and have a successful connectivity test less than 24 hours old. The default model is attempted first. Remaining candidates are limited to free models, with at most three candidate attempts per chat request (the selected primary plus up to two fallbacks). Failover occurs for HTTP 408, 425, 429, 5xx, network/timeouts, and invalid/empty provider responses. It does not retry credential or permission errors, which need an owner fix.

## Limits

The SQLite Durable Object stores daily counters transactionally. RxORA limits chat to 5 prompts per Telegram user per UTC day and limits provider attempts to 40/day and 12/minute across both connectivity probes and chat. The initial chat quota reservation and first provider-attempt reservation are atomic, so an exhausted global quota does not grow the per-user counter map. Every fallback attempt consumes another provider-attempt slot. Other calls made with the same provider key outside RxORA still consume upstream quota.

## Privacy and clinical scope

The Mini App requires an explicit user acknowledgement before sending chat. It warns users not to submit patient identifiers, prescription images, or patient records. The Worker does not persist chat messages. The upstream provider may process or retain requests under its own terms. The assistant is restricted by its system prompt to general education and a basic server-side guard blocks common individual-dose requests. These controls are not a clinical-grade safety system.

The chat has no access to the uploaded PDF references or verified RxORA medication catalog. It must not pretend to cite or retrieve those sources. No patient-specific dosing, prescribing, diagnosis, or clinical interaction clearance is allowed.


## Cloudflare Free plan considerations

Cloudflare's published Workers Free Durable Objects (SQLite) allowance includes 100,000 requests/day, 13,000 GB-seconds/day, 5 million SQLite rows read/day, 100,000 SQLite rows written/day, and 5 GB storage. On Workers Free, exceeding the applicable limit causes operations to fail rather than creating automatic paid overage. On Workers Paid, usage beyond included allocations may incur charges. The upstream model's free status does not by itself make the Cloudflare hosting account free; verify the account plan and spending settings before launch.

## Health endpoint semantics

`GET /health` reports gateway configuration separately from chat readiness. `status: "ok"` means required secrets and the registry binding are present and the registry can be read. `userChatEnabled: true` is returned only when there is at least one active, successfully tested (within 24 hours), policy-allowed default or free candidate. An installed gateway with no tested active model therefore reports `status: "ok"` and `userChatEnabled: false`.

## Release sequence

1. Apply the local source patch and run the complete validation script. Review `git diff` and `git diff --check`.
2. Verify Cloudflare account plan and the current Durable Objects limits/pricing. Create the Worker shell only if needed; the manual workflow performs a Wrangler dry-run before deployment.
3. Set only the numeric Telegram bot ID and exact HTTPS Mini App origin in Wrangler's public config. Do not copy the Bot API token into Wrangler.
4. Configure `OWNER_TELEGRAM_IDS` and `VAULT_ENCRYPTION_KEY` as Cloudflare Worker secrets. Generate the 32-byte vault key locally and keep a secure offline backup. It cannot be recovered if lost.
5. Add the scoped `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as GitHub Actions secrets. Never paste secrets into chat or commit them.
6. Review and merge the source to the default branch only after tests pass. Then manually run the GitHub Actions workflow. The SQLite DO migration is applied by Wrangler in that deployment.
7. Check `/health`. Configure the public Worker URL in `miniapp/public/runtime-config.js`, rebuild, and deploy the Mini App through TgCloud only after reviewing its status and diff.
8. In the owner console add an OpenRouter key, configure `openrouter/free`, test it and set it as default. Add one currently available OpenRouter `:free` model as a separately tested active backup. Keep paid access switched off.
9. Test from an ordinary Telegram account, verify a fallback by temporarily using an unavailable free model, verify daily/minute caps, and then conduct a short monitored trial.
