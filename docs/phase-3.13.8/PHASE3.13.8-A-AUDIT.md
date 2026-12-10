# Phase 3.13.8-A — Audit & Provider Architecture

Date: 2026-12-10

## 1. Audited source baseline

Repository: rxoraiq/RxORAbot

Base commit:
d29356de93836975fff5c919fa3caa88991fa339

Base tree:
3fe72c1d6a1ee9f2cafe02000c2623b99e5e377d

Previous release:
Phase 3.13.7 — Free model provider expansion

PR #13 is merged.

## 2. Existing implementation

Primary files:

- cloudflare/ai-gateway/src/index.js
- cloudflare/ai-gateway/src/core.js
- cloudflare/ai-gateway/wrangler.jsonc
- miniapp/src/App.tsx
- miniapp/src/aiGateway.ts
- tests/ai-gateway.test.js

The current gateway uses one AIRegistry Durable Object.

Its deterministic object name is:

rxora-ai-global-registry-v1

The object stores a version 2 model registry using the synchronous
Durable Object KV API backed by SQLite.

## 3. Existing registry structure

Registry fields:

- version
- revision
- updatedAt
- defaultModelId
- allowPaidModels
- allowPaidFallbacks
- allowPremiumModels
- models

The current model registry limit is 20 models.

Each model currently stores:

- id
- provider
- label
- modelId
- billingTier
- accessTier
- encryptedKey
- active
- cooldownUntil
- createdAt
- updatedAt
- lastTest

The encryptedKey field contains AES-256-GCM encrypted provider
credentials.

The vault encryption key is supplied through the Worker secret
VAULT_ENCRYPTION_KEY.

## 4. Existing storage records

The current Durable Object also uses records for:

- registry
- chatUsage
- chatConsent:<telegram-user-id>

Registry writes use revision checks and transactionSync().

Quota updates also use transactionSync().

The current implementation does not have a separate logical
ProviderConnection collection or a dynamic ModelCatalog collection.

## 5. Existing provider definitions

The current fixed provider definitions include:

- OpenRouter
- Groq
- Z.AI
- Cloudflare Workers AI
- OpenAI
- DeepSeek
- Together AI
- Mistral

Provider URLs are fixed in the backend.

Arbitrary user-supplied provider URLs are not accepted.

## 6. Existing quota and routing behavior

Current internal limits:

- 5 chat prompts per user per UTC day
- 40 provider attempts per UTC day
- 12 provider attempts per minute
- Maximum 3 provider attempts per chat request

These are RxORA limits, not the upstream provider's quota.

Current routing uses:

- configured default model
- model activation state
- recent successful connectivity test
- billing policy
- model cooldown
- cross-provider fallback preference

HTTP 429 handling currently reads selected rate-limit headers
and Retry-After.

When no usable reset information is present, the existing
implementation uses a conservative default cooldown.

The current chat endpoint is non-streaming.

## 7. Existing free policy limitations

OpenRouter free classification is inferred for:

- openrouter/free
- supported OpenRouter :free model IDs

Other provider models depend on owner-selected billing tiers.

This is not yet a provider-account-level proof of free entitlement.

## 8. Existing security properties

- AES-256-GCM credential encryption
- owner authorization using Telegram initData
- fixed provider endpoints
- CORS origin restrictions
- bounded request and response sizes
- no public encrypted credential response
- provider failure logs omit credential values
- paid model access blocked by default

These protections must remain intact.

## 9. Database inspection findings

The production namespace is SQLite-backed.

The Durable Object uses the KV storage API.

Inspection of SQLite metadata succeeded, but direct external SQL
access to internal KV record contents was rejected by SQLite
authorization.

The application must use its own Durable Object storage API
to read and modify these records.

The internal SQLite KV table must not be manipulated directly.

## 10. Backup status

A local untracked review-backup file exists:

cloudflare/ai-gateway/src/index.js.review-backup

Its contents must be retained.

A Cloudflare SQLite export request previously returned an archive
of 243,766 bytes, but a separately stored and restore-verified
production backup has not yet been established.

Therefore, production migration remains blocked until the
backup and recovery gate is satisfied.

## 11. Baseline tests

Verified on the previous release:

- Full tests: 222 passed
- Gateway tests: 48 passed
- TypeScript: passed
- Vite production build: passed
- git diff --check: passed

## 12. Known gaps

- no Provider Connections collection
- no automatic provider model discovery
- no provider-level credential deduplication
- no verified account quota manager
- no model capability registry
- no task-aware model ranking
- no complete provider-level quota reservations
- no persistent router activity analytics
- no real document and image chat routing

## 13. Phase A scope

This audit is documentation-only.

It does not modify production storage, Worker secrets,
provider credentials, existing model records, or deployment
configuration.
