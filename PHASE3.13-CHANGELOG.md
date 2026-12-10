# Phase 3.13.0 — Free AI Routing and User Chat

## Added
- Telegram-authenticated general educational chat endpoint (`POST /chat`).
- Server-side deterministic free-model classification: OpenRouter `openrouter/free` and OpenRouter `:free` model IDs only.
- Paid model policy disabled by default; owner must manually enable it.
- Paid models are never automatic fallbacks; disabling paid access clears/deactivates paid models.
- Automatic failover to additional active, recently tested free models on transient upstream failures and rate limits.
- SQLite-backed Durable Object model registry with revision-checked transactional writes.
- Durable Object daily usage tracking: 5 chat prompts per Telegram user/day, 40 upstream attempts/day, 12 upstream attempts/minute.
- Bounded request/response body reading, upstream timeout, no redirects, no public exposure of keys/ciphertext.
- Consent warning and general-education-only assistant UI in Arabic and English.
- A small set of new deterministic tests for cost policy, paid gates, fallback, quotas, and registry revisions.

## Safety boundaries
- No connection to source PDFs, clinical reference content, drug catalogue, or patient data.
- No diagnosis, prescription, individualized dosing, or clinically validated interaction decision.
- Common dose requests are blocked by a basic server-side guard. This is not a clinical-grade classifier.
- Chat input is not persisted by RxORA; requests are sent to OpenRouter and its selected upstream model provider under their terms.

## Deployment state
- Local source patch only. No Cloudflare deployment, Git commit/push, TgCloud push, or schema migration is performed.
- Cloudflare SQLite Durable Object migration tag is added to Wrangler configuration and applies only when the manual Worker deployment workflow is run.

## Validation in the packaging workspace

- 22 AI Gateway security/routing tests pass in a Node test harness.
- The installer is verified against a synthetic Phase 3.12 repository fixture; this is not a run against the user’s Termux repository.
- GitHub Actions performs `wrangler deploy --dry-run` before its manual deployment step.
- No real API key, Cloudflare account secret, production Worker, Mini App, TgCloud deployment, commit, or push was used.

## Phase 3.13.1 installer repair (2026-12-10)
- Corrected the App.tsx patcher to tolerate spaces around state assignment operators found in the user's actual file.
- Replaced a brittle full function text match with a bounded function-name/next-function anchor.
- Made paid-policy UI insertion anchor to the existing `aiGatewayError` line.
- Replaced an undeclared `ArrowRight` icon reference with the already imported `ChevronRight`.
- No Worker behavior or cost policy changed in this installer-only repair.
