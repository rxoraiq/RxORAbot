# Phase 3.13.13 — Together API host alignment

## Changed
- Align the existing Together chat-completion and synthetic connectivity-probe base URL with Together's currently documented OpenAI-compatible API host: `https://api.together.ai/v1`.
- Keep the model discovery endpoint fixed at `https://api.together.ai/v1/models`; discovery and chat remain separate operations.

## Compatibility and safety
- Preserve the OpenAI-compatible `/chat/completions` request path and request body.
- Preserve exact provider model IDs, encrypted ProviderConnection credentials, model billing/access policy, and fallback behavior.
- Do not use the legacy `api.together.xyz` hostname in the current Together provider configuration.
- No live provider request, secret change, Worker deployment, Durable Object migration, production storage write, or Mini App deployment is performed.

## Validation
- A regression test asserts the Together provider base URL uses the documented host.
- GitHub Actions must pass root tests/build, AI Gateway tests, and the pinned Wrangler dry-run.
