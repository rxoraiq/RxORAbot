# Phase 3.13.8-B — Design Corrections and Data Model Contract

Date: 2026-12-10
Status: Owner-accepted architecture — documentation only; implementation planning authorized
Base: `main` at `577a3f9f2cc692e1dffa8c3c34e9decc5389ed5e`
Related ADR: `docs/phase-3.13.8/PROVIDER-ARCHITECTURE-ADR.md`

## 1. Purpose and scope

This document resolves the data-model ambiguities that must be settled before Phase 3.13.8-B implementation. It clarifies (1) provider credentials versus provider-side account/project identity, (2) provider-wide model definitions versus connection-specific model access, (3) shared upstream quota scopes versus RxORA reservations, and (4) the evidence required for FREE_ONLY routing.

This document is a documentation-only design contract. Owner acceptance authorizes implementation planning and a separate reviewed code PR; it does not authorize production Durable Object data mutation, migrations, secret changes, deployment, or production traffic changes. Where it conflicts with the earlier proposed ADR on these four subjects, this document is the more specific design contract. The ADR remains in force for unrelated security, routing, capability, streaming, and subscription decisions.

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
- `scopeRef` (typed reference to a connection, verified principal, provider model definition, connection-model access pair, or provider scope)
- `limitType`
- `unit` (`requests`, `tokens`, `neurons`, `credits`, or provider-defined unit)
- `window`
- `limit`
- `remaining`
- `resetAt`
- `source`
- `observedAt`
- `expiresAt` or adapter-defined freshness policy
- `confidence`

Unknown values MUST remain unknown; they must not be filled from estimates or assumed reset times.

### 4.2 Bind multiple connections to the same quota bucket

Use an explicit typed subject-to-quota-bucket binding relation. Its subject may be a ProviderConnection, ProviderPrincipal, ProviderModelDefinition, or ConnectionModelAccess. Multiple ProviderConnections MUST be able to reference the same quota bucket when the provider confirms that the quota is shared. Model-specific buckets MUST bind to the exact model definition or connection/model-access pair they describe. This is essential when several API keys belong to one account/project and consume the same account-level limit.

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
- references to applicable ProviderQuota bucket(s) when quota-limited; quota limits, remaining values, and reset times remain canonical only in those ProviderQuota records;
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
- `quotaBucketBinding:v1:<subject-type>:<subject-id>:<quota-bucket-id>` — supports connection-, principal-, and connection/model-specific scopes;
- `quotaReservation:v1:<quota-bucket-id>:<reservation-id>` — includes an idempotency key and explicit reservation lifecycle state;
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
- treat legacy Registry v2 `billingTier: 'free'` and model-name `:free` inference as unverified, mapping them to `unknown` for FREE_ONLY until current connection/model-specific evidence is re-established;
- create one ProviderModelDefinition per provider/model identity;
- create ConnectionModelAccess records for each verified connection/model pair;
- retain unknown availability, billing, and quota evidence as unknown;
- write idempotently and retain the legacy Registry v2 read path until cutover validation passes;
- never delete legacy records during the initial migration.

The production migration remains blocked until the separate backup, logical snapshot, staging, rollback, and owner-authorization gates in `MIGRATION-AND-RECOVERY-PLAN.md` are demonstrably satisfied. A downloaded export archive alone is not a restore-verified backup.

## 8. CI reproducibility hardening prerequisite

**Status: Completed for the AI Gateway package in `main` as of `41d335054173d06cd618305d97112e38e46d5999`.**

The Gateway package has a committed `cloudflare/ai-gateway/package-lock.json` with `lockfileVersion: 3`. The `.github/workflows/check.yml` workflow uses Node.js 22, installs the Gateway package from its own working directory with `npm ci --no-audit --no-fund`, runs the Gateway test suite, and validates the Worker bundle with the pinned Wrangler dry-run.

The declared Wrangler version remains pinned at `4.172.1`. The Gateway-specific lockfile and CI installation requirement from this section are therefore satisfied in the current `main` branch.

The root project installation in the same workflow still uses `npm install` despite the root lockfile. That is a separate root-level reproducibility follow-up and is not represented as completed by the Gateway lockfile change.

Transitive dependency versions must continue to be generated by npm from the supported package manifest and toolchain; do not hand-author them. The successful Wrangler dry-run validates the bundle/configuration for that CI run, not production deployment or Durable Object migration.

## 9. Phase B implementation acceptance criteria

The design decision gate was satisfied by explicit owner acceptance recorded on 2026-12-10. Implementation may proceed only through a separate reviewed code PR, and its tests MUST demonstrate at least:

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

The ADR references this contract and is aligned with it. **Owner acceptance recorded: 2026-12-10.** The project owner explicitly accepted the corrected architecture and authorized proceeding with implementation planning and a separate Phase 3.13.8-B code PR. This acceptance does not authorize Worker deployment, production Durable Object data mutation, production migration, secret changes, or traffic changes.

No production data mutation or deployment is authorized by this document.


## 12. Technical review clarifications

This section closes implementation-level ambiguities found during technical review. It is part of the design contract and takes precedence over less-specific field or key wording in earlier sections.

### 12.1 Credential and principal fingerprint key management

Credential fingerprints and provider-principal scope fingerprints MUST use keyed HMAC with explicit domain separation and a recorded key version.

The HMAC key MUST be a separate Worker secret from `VAULT_ENCRYPTION_KEY`. Do not derive fingerprints from plaintext, an ordinary hash, or the AES encryption key.

Store the fingerprint algorithm and key version alongside the opaque fingerprint value. Never return the value to the browser or write it to logs.

Rotation MUST be versioned and planned so existing credentials can still be deduplicated and re-indexed before an old fingerprint key is retired. A fingerprint-key rotation must not silently create duplicate connections or merge unrelated connections.

### 12.2 Canonical model identity and capability evidence

Enforce one canonical `ProviderModelDefinition` for each exact provider + providerModelId pair. The identity must not depend on display name, model alias, or API key. Model catalog indexes are rebuildable from canonical definitions.

Keep provider-declared capabilities distinct from empirically verified capabilities and measured quality.

A successful text-chat probe proves only that tested text-chat operation at that time. It does not prove vision, PDF/document input, audio, function calling, structured output, or Arabic quality.

Each capability used as a routing requirement MUST have evidence with source, checkedAt, confidence, and expiry or refresh policy. Unknown capability evidence remains unknown and cannot satisfy a required-capability filter.

### 12.3 Typed quota scopes, complete bindings, and freshness

A quota bucket MUST identify the exact upstream limit bucket, including provider, scope type, typed scope reference, limit type, unit, window, and a stable opaque bucket identity.

A typed scope reference must distinguish at least:
- a key/credential connection;
- a verified account, organization, project, or workspace principal;
- a provider-wide model definition; and
- a specific connection/model-access pair where quota is connection-and-model-specific.

The binding relation MUST support all these subject types. A connection-only binding is insufficient for a model-scoped quota because it cannot identify which candidate model the quota applies to.

The router must resolve all buckets applicable to the candidate connection/model before admission.

Each observation MUST include `observedAt` and an adapter-defined `expiresAt` or freshness policy. A stale observation is not proof of remaining quota. Missing remaining/reset data stays unknown; it must never be treated as unlimited.

For FREE_ONLY, stale or unknown quota evidence fails closed unless the provider's documented hard-block behavior independently proves that exceeding the free limit cannot create a charge.

Quota observations must identify the exact scope they describe. A model-scoped quota must not be applied to every model on a connection, and a connection-level quota must not be mistaken for an account-wide quota. A missing or stale observation remains unknown, not unlimited.

### 12.4 Reservation lifecycle and idempotency

A local reservation MUST record:
- request/idempotency identity;
- quota bucket;
- reserved unit amount;
- creation time and expiry;
- lifecycle state: `pending`, `dispatching`, `committed`, `released`, `expired`, or `uncertain`.

One candidate request may require reservations against several shared buckets. All applicable local reservations MUST be checked and committed atomically in one Durable Object transaction. No network call may run inside `transactionSync()`.

Retries of the same logical attempt must not double-reserve. The idempotency record must be retained for at least the maximum supported retry/replay period and the applicable quota window, whichever is longer.

Reservation state semantics:
- `pending`: created atomically before an upstream dispatch; no upstream request has started;
- `dispatching`: a durable dispatch intent was recorded atomically immediately before starting the upstream request; after a crash this state must be treated as potentially dispatched;
- `committed`: provider evidence or adapter semantics establish that usage was counted;
- `released`: evidence establishes that the request was not dispatched or did not consume quota;
- `uncertain`: the request may have reached the provider, but consumption cannot yet be established;
- `expired`: the reservation can safely stop affecting the relevant quota window under documented adapter semantics.

All reservations for a candidate request MUST transition from `pending` to `dispatching` atomically before the upstream request begins. The durable `dispatching` marker is the boundary after which the request may have reached the provider. If the Worker crashes while a reservation is `dispatching`, recovery MUST treat it as `uncertain`; it MUST NOT automatically release or resend that logical attempt unless the provider adapter proves that retry is idempotent. A timeout, connection reset, or lost response after dispatch MUST NOT automatically release the reservation. Keep it `uncertain` and account for it conservatively until provider usage evidence reconciles it or the applicable quota window safely expires. Expiry MUST NOT be used to erase an unresolved dispatched attempt prematurely.

A local reservation is not an upstream reservation and must not overwrite the provider's observed remaining value.

Where a safe request/token reservation cannot be calculated, keep capacity unknown and do not claim that quota is sufficient. Unknown or stale quota evidence blocks FREE_ONLY admission. It does not, by itself, prove that a paid candidate has no capacity; a paid attempt may proceed only when the owner has explicitly enabled paid usage, the applicable billing policy permits it, and RxORA's independent local limits and provider error handling remain enforced. This exception must never turn unknown free entitlement or quota into FREE_ONLY eligibility.

### 12.5 Cooldown and failover scope

A provider error must be classified as key-, model-, principal/account-, project-, or provider-scoped only when the response semantics or provider evidence support that scope.

Persist cooldown against the narrowest justified scope.

A key-scoped 429 must not automatically block a different verified connection/account. An account/project-scoped 429 must block every connection bound to that shared quota bucket.

An unresolved scope must be represented explicitly and handled conservatively without conflating unrelated provider accounts.

The in-memory candidate exclusion, persisted cooldown, and quota-bucket exhaustion logic MUST use the same resolved scope.

Provider name alone is not a sufficient identity for shared quota or cooldown.

### 12.6 Legacy FREE_ONLY compatibility

The current Registry v2 implementation accepts owner-entered `billingTier: 'free'` and infers OpenRouter free status from `:free` model IDs. Those are legacy hints, not the account-aware evidence required by this contract.

During migration and cutover:
- preserve legacy values for audit and rollback, but classify them as `unknown` for FREE_ONLY until re-verified for the exact connection/model pair;
- do not convert the legacy `billingTier: 'free'`, a `:free` suffix, or an owner tier edit into `free_verified`;
- keep trial and promotional balances excluded;
- do not silently use the legacy routing path to bypass the new FREE_ONLY fail-closed checks after cutover.

This is a deliberate tightening of old behavior. Any temporary compatibility period must be explicit, bounded, and must not describe unverified legacy entries as verified-free.

## 13. Additional acceptance tests

In addition to §9, implementation tests MUST demonstrate:
- fingerprint key versioning and rotation do not merge unrelated provider credentials or duplicate identical credentials;
- a legacy v2 owner-entered free tier and an OpenRouter `:free` suffix remain `unknown` until connection/model entitlement is verified;
- a stale ProviderQuota observation cannot satisfy FREE_ONLY;
- model-scoped quota buckets are bound to the correct ProviderModelDefinition/ConnectionModelAccess, not every model on the connection;
- two different known ProviderPrincipals for the same provider do not share cooldown or quota;
- a key-scoped 429 permits eligible failover to a different verified connection, while a shared account/project-scoped 429 blocks all bound connections;
- duplicate/retried requests cannot create duplicate quota reservations;
- a crash after the durable `dispatching` marker cannot cause automatic release or unsafe replay of the same logical attempt;
- reservation release, commit, expiry, and concurrent multi-bucket reservation are atomic;
- a successful text probe does not mark untested modalities/capabilities as verified.

## 14. Review and decision status

Technical review of this document and its relationship to the current ADR and Worker implementation is complete. The ADR is aligned with this contract. **The project owner explicitly accepted this architecture on 2026-12-10.** This satisfies the architecture decision gate for implementation planning and a separate code PR; all production migration, secret-change, deployment, and traffic-change gates remain independently blocked until separately reviewed and authorized.

No Worker implementation, Durable Object write, production migration, deployment, or traffic change is authorized by this review.
