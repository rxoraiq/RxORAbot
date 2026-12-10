# Phase 3.13.5 — Groq compatibility, provider failover, and model access tiers

## Changes
- Added provider-aware request construction: Groq uses max_completion_tokens; OpenRouter keeps its reasoning controls.
- Updated the Groq preset to openai/gpt-oss-20b; existing saved model records are not overwritten.
- Added owner-selected provider billing classification (free quota vs paid/unknown). Paid/unknown provider models remain blocked by default.
- Added per-model user access classification (free for all vs Premium locked) and a separate owner override switch.
- Added a saved-model tier editor so existing Groq/OpenRouter records can be reclassified without re-entering or replacing API keys.
- Added same-request cross-provider fallback and bounded provider cooldown after HTTP 429.
- Added regression coverage for Groq, failover, cooldowns, and Premium access locking.

## Safety and compatibility
- Legacy Durable Object v2 records remain readable; missing access tier is treated as legacy free access, while new model submissions default to Premium unless explicitly selected.
- No Durable Object class, database schema, or migration changes are introduced.
- No API keys, prompts, response text, or provider error bodies are logged.
- A fallback receives the same user-authored messages and RxORA system prompt, but different models cannot be guaranteed to have identical accuracy.
- Subscription-based Premium unlock is not enabled yet; current override is owner-controlled and global. A signed server-side subscription entitlement is a separate follow-up.
- Gemini is not added to RxORA medical chat: current Gemini API Additional Terms prohibit use in clinical practice or to provide medical advice.

## Deployment
- Local source and tests only. No Worker deployment, secret change, Mini App push, TgCloud backend deployment, or migration is performed.


## Review corrections
- Restricted automatic free-model inference to OpenRouter IDs only; other providers with a :free suffix remain paid/unknown unless explicitly owner-classified.
- Preserve saved billing and user-access tiers when editing a model without resubmitting those fields.
- Report the first eligible candidate as the primary when no default model is configured.
- Clarified that Groq can enforce project-specific quotas beneath organization-wide limits.
- Added regression tests for provider-scoped free inference, tier preservation, and primary/fallback reporting.
