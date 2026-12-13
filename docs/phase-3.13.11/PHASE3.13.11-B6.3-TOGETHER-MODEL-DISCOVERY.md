# Phase 3.13.11 — B6.3 Together AI Model Discovery

Date: 2026-12-13

Status: Draft implementation for review. This change adds owner-triggered Together AI model catalogue discovery only. It does not enable inference routing, activate models, alter billing policy, or deploy a Worker.

Base: B6.2 provider directory and OpenRouter catalogue branch.

## 1. Official endpoint contract

Together AI documents `GET https://api.together.ai/v1/models` with bearer authentication. The endpoint lists Together's open-source models and returns a top-level JSON array. The documented model fields include required `id`, `object` (always `model`), `created`, and `type`; optional `display_name`, `organization`, `link`, `license`, and `context_length`; and a `pricing` object. The documented `type` enum is `chat`, `language`, `code`, `image`, `embedding`, `moderation`, and `rerank`.

Official references:
- https://docs.together.ai/reference/models
- https://docs.together.ai/docs/inference/openai-compatibility (models.list is documented as `GET /v1/models`; base URL `https://api.together.ai/v1`).

The adapter uses the exact fixed model-list endpoint. It does not change the existing `PROVIDERS.together.baseUrl` used by the legacy chat path; catalogue and chat endpoint changes remain separate.

## 2. Scope and normalization

- Reuse the existing owner-authorized `/owner/provider-model-definitions/discover` route and the encrypted Together ProviderConnection. The API key is decrypted only inside the Worker and is never returned, logged, or persisted in plaintext.
- Treat the documented open-source model listing as provider-global metadata. Store `ProviderModelDefinition` with `discoverySource: provider_api` and `catalogVersion: together-models-api-v1`.
- Accept only the documented top-level array, cap it at 5,000 entries and 2 MiB response bytes, enforce a 20-second request timeout and the existing 30-second invocation budget, reject redirects, and use no undocumented pagination.
- Validate model IDs, required `object`, `created`, and `type` fields, bounded display/organization strings, optional positive context length, and duplicate IDs. Unknown model types fail closed so the entire catalogue is not incorrectly called complete.
- Map only explicit, semantically supported type hints: `chat` to `textChat`, `code` to `coding`, `embedding` to `embeddings`, and `rerank` to `reranking`. Other declared categories do not produce guessed modalities or capabilities.
- Do not import the API `pricing` object as billing evidence in this phase. Do not infer free status, plan, entitlement, or quota from price-shaped fields.

## 3. Access and entitlement boundary

A successful Together model-list request does not prove that the specific connection can invoke every returned model. The adapter returns no `accessObservation`; therefore it creates no `ConnectionModelAccess` records. It cannot change entitlement, billing evidence, quota, test evidence, activation, default selection, or routing eligibility.

## 4. Owner directory

Together moves from `chat_only` to `chat_and_provider_catalog` in the Owner Provider Directory. Its source link points to the official endpoint reference. `freeEntitlementVerified` remains false.

## 5. Explicit exclusions

- No change to Together chat base URL, chat requests, model routing, fallback or inference.
- No Cloudflare adapter; account ID is not yet a per-connection context and Model Search is not treated as an authoritative complete enumeration.
- No Z.AI adapter; no documented authenticated model-list operation is included in this phase.
- No new credentials, secrets, Durable Object schema changes, migrations, production writes, deployments, or registry-v2 changes.

## 6. Acceptance tests

- Fixed HTTPS endpoint, GET, Bearer header, redirect rejection, no-store cache.
- Top-level JSON array accepted; envelope response rejected for Together.
- Required fields, allowed type enum, duplicate identities, bad IDs, invalid context and bad organization data rejected.
- Explicit type hints mapped without modality inference.
- API pricing is not persisted as pricing evidence.
- Together discovery stores global model definitions and creates no connection access record.
- Existing OpenAI, Groq, DeepSeek, Mistral and OpenRouter tests remain unchanged and passing.
- Root tests/build and Gateway tests pass; GitHub Actions performs Ubuntu Wrangler dry-run.
