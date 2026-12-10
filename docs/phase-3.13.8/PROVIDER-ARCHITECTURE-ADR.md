# RxORA Provider Architecture — Architecture Decision Record

Status: Owner-accepted architecture — aligned with the Phase 3.13.8-B design contract (accepted 2026-12-10)
Phase: 3.13.8-A / 3.13.8-B
Detailed contract: `docs/phase-3.13.8/PHASE3.13.8-B-DESIGN-CORRECTIONS.md`

## 1. Core decision

Separate provider credentials, provider-side quota identity, provider-wide model definitions, connection-specific access, and upstream quota observations.

A `ProviderConnection` represents one credential/API key, not one provider account. One provider-side account, organization, or project (`ProviderPrincipal`) may be associated with multiple connections when that relationship is verified. Do not infer a shared account from the provider name.

A provider-wide `ProviderModelDefinition` is unique by exact provider + providerModelId. A `ConnectionModelAccess` record describes whether a specific credential connection can access that model and under which entitlement.

A model definition must not contain credentials or connection-specific entitlement.

`ProviderQuota` is the canonical source for upstream quota observations. `QuotaReservation` is RxORA's separate local reservation/accounting record.

The detailed B design contract is authoritative for corrected entity, evidence, quota-scope, and FREE_ONLY requirements.

## 2. Storage strategy

Keep the existing `AIRegistry` Durable Object, its current namespace, class, and deterministic object identity.

Do not create a new production namespace or rename the Durable Object class for this phase. Add logically separate versioned records inside the existing Durable Object.

Proposed logical keys:
- `providerConnection:v1:<connection-id>`
- `providerConnectionIndex:v1:<provider>`
- `providerPrincipal:v1:<principal-id>`
- `providerPrincipalIndex:v1:<provider>:<scope-fingerprint>`
- `providerModelDefinition:v1:<model-definition-id>`
- `providerModelIndex:v1:<provider>`
- `connectionModelAccess:v1:<connection-id>:<model-definition-id>`
- `connectionModelAccessIndex:v1:<connection-id>`
- `providerQuota:v1:<quota-bucket-id>`
- `quotaBucketBinding:v1:<subject-type>:<subject-id>:<quota-bucket-id>`
- `quotaReservation:v1:<quota-bucket-id>:<reservation-id>`
- `routerPolicy:v1:active`
- `routerActivity:v1:<bucket>:<request-id>`
- `migration:v1:<migration-id>`

Canonical records are authoritative. Indexes are derived/rebuildable references. Do not store duplicate authoritative remaining/reset values in ProviderConnection or billing evidence.

Use `transactionSync()` for related synchronous storage changes. Never await network operations inside a storage transaction.

## 3. ProviderConnection and ProviderPrincipal

### ProviderConnection

A connection represents one provider credential and its adapter context. Conceptual fields:
- `id`, `provider`
- `encryptedCredential` (AES-256-GCM envelope; server-side only)
- `credentialFingerprint` (keyed, domain-separated HMAC with key version)
- `connectionStatus`, `verificationMetadata`
- `providerPrincipalRefs` (zero or more verified principal references)
- `createdAt`, `updatedAt`, `lastVerifiedAt`

Different API keys remain different connections even when they belong to the same account.

The same credential may be deduplicated only when provider identity, versioned keyed fingerprint, and compatible connection context match. Never merge credentials across providers. Unknown provider account identity remains unknown.

The fingerprint HMAC key must be a separate versioned Worker secret from `VAULT_ENCRYPTION_KEY`. Never expose fingerprints or credential material in public responses or logs.

### ProviderPrincipal

A principal is a non-secret internal representation of a verified provider-side account, organization, project, workspace, or provider-specific quota owner.

Conceptual fields:
- opaque RxORA-generated `id`, `provider`, `scopeType`
- keyed `scopeFingerprint` and fingerprint-key version
- `identitySource`, `verifiedAt`, `confidence`

One principal may be referenced by multiple connections. A connection may reference multiple hierarchical scopes where verified.

Do not expose raw account/billing identifiers to ordinary users. Do not infer identity or shared quota from provider name alone.

## 4. Provider-wide model definitions and connection-specific access

### ProviderModelDefinition

One canonical definition exists per exact provider + providerModelId.

Conceptual fields include:
- `id`, `provider`, `providerModelId`, `displayName`
- `discoverySource`, `catalogVersion`
- `contextLength`, `inputModalities`, `outputModalities`
- `declaredCapabilities`, capability evidence references
- sourced `publicPricingEvidence`
- `modelLifecycleStatus`, `firstDiscoveredAt`, `lastDiscoveredAt`

It must not contain a connection ID, API key, account entitlement, or per-connection availability.

### ConnectionModelAccess

This record joins one ProviderConnection to one ProviderModelDefinition.

Conceptual fields include:
- `id`, `providerConnectionId`, `providerModelDefinitionId`
- `availability` (`available`, `unavailable`, `unknown`)
- `accessSource`, `entitlementStatus`, `billingEvidence`
- `lastDiscoveryAt`, `lastTest`, `lastTestedAt`, `accessExpiresAt`

A model in a public catalog does not prove that a specific connection can access it.

A successful chat probe proves only the tested operation at that time, not free entitlement, quota, vision, PDF, audio, function calling, or other untested capabilities.

Capability evidence must have provenance, confidence, and freshness.

## 5. Billing classification and FREE_ONLY

Keep these classifications:
- `free_verified`
- `free_quota_limited`
- `trial_limited`
- `paid`
- `unknown`
- `deprecated`
- `disabled`

Evaluate eligibility for the pair `ProviderConnection + ProviderModelDefinition`.

FREE_ONLY fails closed and admits only current, high-confidence `free_verified` or `free_quota_limited` access with verified entitlement for that specific pair, no unprotected paid overage, and sufficient or safely hard-blocked applicable quota.

A zero token price, `:free` suffix, public free listing, successful discovery/test, owner-entered free label, trial balance, or missing billing/quota information is not sufficient.

`trial_limited`, paid, unknown, stale, low-confidence, and unknown-overage evidence are excluded.

Never silently fall back to a billable path when free capacity is exhausted or unknown.

Legacy Registry v2 `billingTier: 'free'` and suffix-based inference remain preserved for audit/rollback but map to `unknown` for FREE_ONLY until independently re-verified.

## 6. Capability registry

Represent capabilities independently from model names.

Initial dimensions:
- textChat, multilingual, ArabicQuality, reasoning
- vision, documentUnderstanding, pdf, ocr
- audioInput, audioOutput
- embeddings, reranking
- functionCalling, structuredOutput
- longContext, coding, translation, summarization

Provider-declared capabilities must be distinguished from tested capabilities and measured quality.

Measured quality, especially Arabic quality, must come from RxORA evaluation tests rather than assumptions based on model names.

Unknown capabilities remain unknown and cannot satisfy required-capability filters.

## 7. Provider adapters

Each fixed backend adapter owns:
- fixed base URL and provider credential verification
- model discovery and catalog pagination
- pricing and account-entitlement evidence parsing
- quota/reset parsing and provider-specific error classification
- chat completion format and provider-specific request headers

No arbitrary base URL field is accepted from the owner interface.

Provider APIs and public documentation are evidence sources, not permission to assume account-level free access.

## 8. Quota model

A ProviderQuota record is the canonical latest upstream observation for one identifiable provider quota bucket.

It includes:
- opaque bucket ID, provider, scope type, typed `scopeRef` (connection, verified principal, provider model definition, connection-model access pair, or provider scope)
- limit type, unit, window, limit, remaining, resetAt; unavailable values remain explicitly unknown/null
- source, observedAt, expiresAt/freshness policy, confidence

Scopes may be key, model, account, organization, project, workspace, or provider-specific.

Typed scope references must distinguish a credential connection, verified principal, provider model definition, or connection/model-access pair.

Multiple connections may bind to one shared bucket only when the provider confirms that quota scope. Do not infer shared quota merely because provider names match.

The generalized typed subject-to-quota-bucket binding must allow ProviderConnection-, ProviderPrincipal-, ProviderModelDefinition-, and ConnectionModelAccess-specific scopes. Model-scoped buckets must bind to the exact model definition or connection/model-access pair they describe. The router checks every applicable bucket for the candidate connection/model.

Unknown scope or stale observations remain unknown; they are never unlimited or sufficient by assumption. They block FREE_ONLY admission. They do not alone prove that a paid candidate has no capacity, but any paid attempt requires explicit owner enablement, permitted billing policy, and the independent RxORA local safety limits.

## 9. Atomic reservations and cooldowns

Keep upstream ProviderQuota observations separate from RxORA QuotaReservation records and existing RxORA internal daily/minute limits.

Reservations across all applicable shared buckets must be checked and committed atomically in the existing Durable Object coordination layer.

Reservations require an idempotency identity, reserved units, expiry, and lifecycle state: `pending`, `dispatching`, `committed`, `released`, `expired`, or `uncertain`.

All applicable reservations must transition from `pending` to `dispatching` atomically before an upstream request begins. The durable `dispatching` marker is the boundary after which the request may have reached the provider. A crash while dispatching must be recovered as `uncertain`, never automatically released or resent unless the provider adapter proves retry idempotency.

Retries must not double-reserve. A timeout or lost response after dispatch must remain `uncertain`, not be automatically released. Reconcile ambiguous attempts against provider usage evidence or retain them conservatively until the applicable quota window safely expires. Idempotency retention must cover the supported retry/replay period and applicable quota window.

Do not make network calls inside `transactionSync()`.

Apply cooldown at the narrowest scope supported by provider error semantics.

A key-scoped 429 must not block unrelated verified connections. An account/project-scoped 429 must block all connections bound to that quota bucket.

Unresolved error scope remains explicit and conservative. Provider name alone is not a quota or cooldown identity.

## 10. Intelligent routing

Use deterministic task classification first.

Candidate order:
1. task compatibility and required capability evidence
2. FREE_ONLY / billing eligibility
3. connection and model access health
4. all applicable quota buckets and local reservations
5. model test status and measured quality
6. language support and context capacity
7. latency, failure history, cooldown, and reset information

A model requiring vision cannot be selected for unsupported image input. A non-chat model cannot enter a chat candidate list.

No extra routing-model API call is required for basic classification.

## 11. Streaming

The current gateway uses non-streaming chat completion.

Streaming support is separate.

Once output has been committed to the user, fallback must not silently duplicate or splice a second provider response.

## 12. Subscription compatibility

The architecture may carry future entitlement and budget metadata.

Phase 3.13.8 does not implement Free/Plus/Pro subscription plans, Telegram Stars, payment transactions, subscription pricing, or commercial usage limits.

Premium access remains server-side and must not be inferred from frontend state.

## 13. Migration and release gates

Registry v2 remains readable throughout migration.

Preserve encrypted legacy credentials and decrypt only inside the Worker.

Group only exact matching provider credentials using the versioned keyed fingerprint.

Do not guess principal identity.

Create one ProviderModelDefinition per exact provider/model pair and ConnectionModelAccess per verified connection/model pair.

Keep unknown availability, billing, capability, and quota evidence unknown.

Preserve legacy data and make migration idempotent and rollback-safe.

Production migration remains blocked until the separate backup, logical snapshot, staging, rollback, and owner-authorization gates in `MIGRATION-AND-RECOVERY-PLAN.md` are demonstrably satisfied.

A downloaded export archive alone is not a restore-verified backup.

No deployment or production data mutation is authorized by this ADR.

## 14. Decision status

The earlier one-connection-per-provider-account, connection-scoped model catalog, and connection-only quota-key proposals are superseded by this ADR and the detailed Phase 3.13.8-B contract.

The design is technically aligned, and the project owner explicitly accepted it on 2026-12-10. Implementation planning and a separate reviewed code PR are authorized. Production data mutation, Durable Object migration, secret changes, Worker deployment, and traffic changes remain subject to independent review and explicit authorization.

Implementation must not start until that decision gate is satisfied.
