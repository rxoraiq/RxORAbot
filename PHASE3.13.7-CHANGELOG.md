# Phase 3.13.7 — Free model provider expansion

## Added
- Added fixed OpenAI-compatible Z.AI provider endpoint and GLM-4.7-Flash / GLM-4.5-Flash presets.
- Added account-scoped Cloudflare Workers AI Chat Completions support using a validated 32-hex account ID and a fixed Cloudflare API host.
- CLOUDFLARE_ACCOUNT_ID is an optional runtime Worker secret; deployments do not require it unless the Cloudflare provider is used.
- Added owner UI presets for 10 selected current OpenRouter free chat models, Z.AI Flash models, and Cloudflare Workers AI free-plan models.
- Added mocked regression tests for Z.AI routing, Cloudflare URL construction, missing Cloudflare account ID, and provider-specific model ID validation.

## Free usage notes
- OpenRouter :free models are rate-limited and the free catalog changes over time.
- Z.AI lists GLM-4.7-Flash and GLM-4.5-Flash at $0/token; account limits still apply.
- Cloudflare Workers Free includes 10,000 Neurons/day; requests fail when the daily allocation is exhausted. Workers Paid bills above the daily allocation, so Cloudflare model records default to Paid/unknown until the owner verifies a Free-plan account.
- Direct Gemini API is not integrated; Gemma 4 models are available separately through OpenRouter and Cloudflare Workers AI.

## Catalog correction before release
- Replaced the Cloudflare Nemotron 3 120B preset, deprecated by Cloudflare on November 20, 2026, with the current Qwen 3.8 27B chat model.
- Cloudflare Workers AI presets remain Paid/unknown until the owner verifies the account billing plan and daily Neurons allowance.

## Compatibility and safety
- No Durable Object schema or migration changes.
- Provider URLs remain fixed; arbitrary endpoints are not accepted.
- Existing provider keys remain encrypted; new keys are entered only through the owner UI.
- Existing default model, paid-model policy, paid-fallback policy, and Premium override are unchanged.
- No production deployment is performed by this patch.
