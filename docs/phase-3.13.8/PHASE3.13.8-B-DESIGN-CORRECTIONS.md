# Phase 3.13.8-B — Design Corrections and Data Model Contract

Date: 2026-12-10
Status: Proposed for review — documentation only
Base: `main` at `577a3f9f2cc692e1dffa8c3c34e9decc5389ed5e`
Related ADR: `docs/phase-3.13.8/PROVIDER-ARCHITECTURE-ADR.md`

## 1. Purpose and scope

This document resolves the data-model ambiguities that must be settled before Phase 3.13.8-B implementation. It clarifies (1) provider credentials versus provider-side account/project identity, (2) provider-wide model definitions versus connection-specific model access, (3) shared upstream quota scopes versus RxORA reservations, and (4) the evidence required for FREE_ONLY routing.

This document does **not** authorize Worker code changes, Durable Object writes, migrations, secret changes, deployment, or production traffic changes. Where it conflicts with the earlier proposed ADR on these four subjects, this document is the more specific design contract. The ADR remains in force for unrelated security, routing, capability, streaming, and subscription decisions.

## 2. Canonical entity boundaries

The architecture MUST distinguish five concepts:

- **ProviderConnection** — one provider credential/API-key connection.
- **ProviderPrincipal** — a provider-side account, organization, project, workspace, or other identity that may own or share a quota.
- **ProviderModelDefinition** — a provider-wide model definition independent of any API key.
- **ConnectionModelAccess** — whether one specific connection can access one model, including entitlement/billing evidence for that pair.
- **ProviderQuota** — one canonical upstream quota observation for one identifiable quota bucket/scope.

These concepts MUST NOT be collapsed into one record.

### 2.1 ProviderConnection means one credential, not one account

A ProviderConnection represents one provider credential and its provider-adapter context. It MUST NOT mean that one provider account can have only one connection.

Required conceptual fields:

- `id`
- `provider`
- `encryptedCredential` (AES-256-GCM envelope; server-side only)
- `credentialFingerprint` (keyed HMAC; never plaintext or an ordinary unsalted hash)
- `connectionStatus`
- `verificationMetadata`
- `providerPrincipalRefs` (zero or more verified principal references)
- `createdAt`, `updatedAt`, `lastVerifiedAt`

Different API keys remain different ProviderConnections, even when they belong to the same provider account. A ProviderPrincipal may be referenced by multiple ProviderConnections. The same exact credential may be deduplicated only when provider identity and credential fingerprint match under the approved domain-separated HMAC scheme and connection context is compatible. Credentials from different providers MUST never be merged.

Provider account identity may be unknown. Do not infer that two keys belong to the same account merely because they use the same provider. Attach a shared ProviderPrincipal only when supported by provider verification or explicit, validated account/project metadata. Unknown identity remains unknown.

Do not put raw credentials, decrypted credentials, or credential fingerprints in public responses or logs.

### 2.2 ProviderPrincipal represents quota ownership/sharing

A ProviderPrincipal is a non-secret internal representation of a provider-side quota identity.

Conceptual fields:

- `id` (RxORA-generated opaque ID)
- `provider`
- `scopeType` (`account`, `organization`, `project`, `workspace`, or provider-specific equivalent)
- `scopeFingerprint` (keyed fingerprint of a stable provider-side identifier, where available)
- `identitySource`
- `verifiedAt`
- `confidence`

Do not store raw billing or organization identifiers in browser-visible data. If a provider cannot expose a stable identity, keep the principal unresolved rather than guessing. One ProviderPrincipal may have many ProviderConnections. One connection may be associated with more than one provider-side principal/scope when the provider exposes a hierarchy (for example, organization and project).

## 3. Separate provider-wide model definitions from connection access

The earlier `ModelCatalogEntry.providerConnectionId` proposal MUST be replaced by a global definition plus a connection-specific join.

### 3.1 ProviderModelDefinition

One definition exists per provider/model identity, not once per API key.

Conceptual fields:

- `id`
- `provider`
- `providerModelId`
- `displayName`
- `discoverySource`
- `catalogVersion`
- `contextLength`
- `inputModalities`
- `outputModalities`
- `declaredCapabilities`
- `publicPricingEvidence`
- `modelLifecycleStatus` (`active`, `deprecated`, or `disabled`)
- `firstDiscoveredAt`, `lastDiscoveredAt`

The stable identity is the provider plus the provider's exact model identifier. A model definition MUST NOT contain API credentials, a connection ID, or connection-specific entitlement.

### 3.2 ConnectionModelAccess

This record joins one ProviderConnection to one ProviderModelDefinition.

Conceptual fields:

- `id`
- `providerConnectionId`
- `providerModelDefinitionId`
- `availability` (`available`, `unavailable`, or `unknown`)
- `accessSource`
- `entitlementStatus`
- `billingEvidence`
- `lastDiscoveryAt`
- `lastTest`
- `lastTestedAt`
- `accessExpiresAt`

Connectivity and account entitlement are connection-specific. They MUST NOT be copied into the global model definition. A model appearing in a provider's public catalog does not prove that a particular connection can access it. A successful test proves only the tested operation at that time; it does not, by itself, prove free entitlement or quota.

Public model pricing may be stored with ProviderModelDefinition as sourced evidence. Account plan, per-key access, organization/project entitlement, promotions, and trial state belong to ConnectionModelAccess or associated evidence records.

## 4. One canonical source for upstream quota state

The earlier `ProviderConnection.quotaMetadata` proposal duplicates the separate `providerQuota` records and MUST be removed.

### 4.1 ProviderQuota is canonical for upstream observations

A ProviderQuota record represents the latest known upstream observation for one quota bucket. A bucket corresponds to a provider-defined limit and scope, not necessarily an entire connection.

Conceptual fields:

- `id` (opaque quota-bucket ID)
- `provider`
- `scopeType` (`key`, `model`, `account`, `organization`, `project`, or provider-specific scope)
- `scopePrincipalRef` (when applicable)
- `limitType`
- `unit` (`requests`, `tokens`, `neurons`, `credits`, or provider-defined unit)
- `window`
- `limit`
- `remaining`
- `resetAt`
- `source`
- `observedAt`
- `confidence`

Unknown values MUST remain unknown; they must not be filled from estimates or assumed reset times.

### 4.2 Bind multiple connections to the same quota bucket

Use an explicit connection-to-quota binding relation. Multiple ProviderConnections MUST be able to reference the same quota bucket when the provider confirms that the quota is shared. This is essential when several API keys belong to one account/project and consume the same account-level limit.

The router MUST check every applicable quota bucket for a candidate connection/model, including key-level and shared account/project/model buckets. Do not create independent quota buckets merely because API keys differ when the upstream limit is shared. Conversely, do not assume shared quota where the provider's scope is unknown. Unresolved scope MUST be represented explicitly and handled conservatively.

### 4.3 Separate upstream observations from RxORA reservations

Provider-reported usage/quota and RxORA's local reservation counters are different measurements:

- `ProviderQuota` is the canonical source for observed upstream quota state.
- `QuotaReservation` records RxORA's local reservations/attempt accounting.
- Existing RxORA internal daily/minute limits remain separate from upstream provider limits.

Reservations across all applicable shared buckets MUST be checked and committed atomically inside the existing Durable Object coordination layer. Network calls MUST NOT occur inside `transactionSync()`.

A local reservation does not prove that upstream quota was reserved. Provider-reported remaining quota does not automatically include in-flight RxORA reservations unless the provider's semantics establish that.

A provider-wide cooldown MUST only be applied at the scope justified by provider error semantics/evidence. Do not automatically block every API key for a provider when a 429 is known to affect only one key; do not retry another key when evidence shows account/project-wide exhaustion.

## 5. FREE_ONLY requires current, account-aware evidence

Billing eligibility MUST be evaluated for the pair `ProviderConnection + ProviderModelDefinition`, not inferred from a model name or global price alone.

Keep the classification vocabulary:

- `free_verified`
- `free_quota_limited`
- `trial_limited`
- `paid`
- `unknown`
- `deprecated`
- `disabled`

### 5.1 Minimum evidence record

A billing/entitlement decision MUST retain:

- classification and decision reason;
- provider and model identity;
- connection and applicable account/project scope;
- evidence source (provider API, official provider pricing/plan documentation, or verified owner-supplied evidence);
- provider plan/entitlement reference where available;
- whether model usage is included in that plan;
- whether usage can incur overage charges;
- overage behavior (`hard_block`, `paid_overage`, or `unknown`);
- quota scope and applicable limit/remaining/reset evidence when quota-limited;
- `checkedAt`, `expiresAt`, and `confidence` (`high`, `medium`, or `low`).

Do not expose provider account identifiers or evidence payloads containing sensitive account data to ordinary users.

### 5.2 FREE_ONLY admission rules

FREE_ONLY MUST fail closed. It may admit only `free_verified` or `free_quota_limited` access supported by current, high-confidence evidence.

All of the following must be true:

1. the specific connection's account/key entitlement covers the specific model;
2. the evidence establishes that the request is included without charge;
3. there is no unprotected paid-overage path;
4. if the provider imposes a free quota, the applicable quota scope is known and sufficient for the request, or the provider hard-blocks usage at the free limit;
5. evidence is not expired or stale under the adapter's documented refresh policy;
6. model availability and required capabilities are verified.

The following MUST NOT qualify a model for FREE_ONLY by themselves:

- a zero input/output token price;
- a `:free` suffix or free-model listing without connection/account entitlement proof;
- a successful model discovery or test request;
- an owner-entered label that says "free";
- a trial or promotional balance;
- missing billing or quota information.

`trial_limited` is excluded from FREE_ONLY. `paid`, `unknown`, expired evidence, insufficient confidence, and unknown overage behavior are excluded. If free quota is exhausted or cannot be established safely, do not silently fall back to a billable path.

When evidence changes or expires, recompute the classification. Preserve provenance so an audit can explain why a connection/model was admitted or rejected.

## 6. Proposed logical storage keys

The following versioned key families are recommended inside the existing AIRegistry Durable Object. They are logical application records, not direct SQL tables.

- `providerConnection:v1:<connection-id>`
- `providerConnectionIndex:v1:<provider>`
- `providerPrincipal:v1:<principal-id>`
- `providerPrincipalIndex:v1:<provider>:<scope-fingerprint>`
- `providerModelDefinition:v1:<model-definition-id>`
- `providerModelIndex:v1:<provider>`
- `connectionModelAccess:v1:<connection-id>:<model-definition-id>`
- `connectionModelAccessIndex:v1:<connection-id>`
- `providerQuota:v1:<quota-bucket-id>` — canonical latest upstream observation
- `connectionQuotaBinding:v1:<connection-id>:<quota-bucket-id>`
- `quotaReservation:v1:<quota-bucket-id>:<reservation-id>`
- `routerPolicy:v1:active`
- `routerActivity:v1:<bucket>:<request-id>`
- `migration:v1:<migration-id>`

Indexes are derived references and MUST be repairable/rebuildable from canonical records. Do not store duplicate authoritative remaining/reset values in ProviderConnection.

## 7. Registry v2 compatibility and migration constraints

Registry v2 remains readable and must not be removed as part of this design-correction change.

The future migration MUST:

- preserve the existing Durable Object class, namespace, and deterministic object identity;
- preserve encrypted legacy credentials and decrypt only inside the Worker;
- group legacy models by exact provider plus verified credential fingerprint;
- create separate ProviderConnections for different keys, even when they share one ProviderPrincipal;
- avoid guessing account/project identity from provider name alone;
- create one ProviderModelDefinition per provider/model identity;
- create ConnectionModelAccess records for each verified connection/model pair;
- retain unknown availability, billing, and quota evidence as unknown;
- write idempotently and retain the legacy Registry v2 read path until cutover validation passes;
- never delete legacy records during the initial migration.

The production migration remains blocked until the separate backup, logical snapshot, staging, rollback, and owner-authorization gates in `MIGRATION-AND-RECOVERY-PLAN.md` are demonstrably satisfied. A downloaded export archive alone is not a restore-verified backup.

## 8. CI reproducibility hardening prerequisite

The AI Gateway package currently pins Wrangler in `cloudflare/ai-gateway/package.json`, but the repository does not yet include a Gateway-specific lockfile and CI installs that package with `npm install`.

Before implementation begins, add and review `cloudflare/ai-gateway/package-lock.json`, generated from the declared package manifest with the project's supported Node/npm toolchain, and change the Gateway CI install step to `npm ci`.

Do not hand-author transitive dependency versions. The lockfile change should be validated in a separate, narrowly scoped CI-hardening change or a clearly isolated part of the implementation PR. The current successful dry-run proves bundle/config validation for that run; it does not make the un-locked transitive dependency tree reproducible.

## 9. Phase B implementation acceptance criteria

Phase 3.13.8-B implementation is not ready to begin until the design is reviewed and these decisions are accepted. Implementation tests must demonstrate at least:

- two distinct API keys for one verified account create two ProviderConnections and share applicable account/project quota buckets;
- two unrelated accounts using the same provider remain separate;
- one key with multiple model definitions does not duplicate global model records;
- a model in the public catalog but unavailable to a connection is not routable;
- connection-specific access and billing do not contaminate another connection's state;
- multiple quota scopes are checked and reserved atomically;
- upstream quota observations are distinct from RxORA reservation counters;
- quota exhaustion applies cooldown/failover only at the evidenced scope;
- zero price, model suffix, discovery success, and trial status cannot independently enter FREE_ONLY;
- stale, unknown, low-confidence, or paid-overage evidence fails closed;
- hard-blocked free quota exhaustion does not trigger a paid fallback;
- idempotent migration, legacy reads, backup validation, and rollback tests pass;
- no plaintext key, ciphertext, fingerprint, or sensitive account identifier appears in public responses or logs.

## 10. Explicit non-goals

This document does not implement a production Durable Object migration, Worker deployment or traffic change, new provider adapters or live credential verification, automatic model discovery, dynamic task routing/model ranking, image/document/OCR/streaming chat, subscription plans, Telegram Stars, payment transactions, or changes to user-facing prescription functionality. These remain separate reviewed work items.

## 11. Decision gate

After review, update the ADR to reference this contract and mark the resulting decisions as accepted. Only then should implementation tickets and the Phase 3.13.8-B code PR be created.

No production data mutation or deployment is authorized by this document.
