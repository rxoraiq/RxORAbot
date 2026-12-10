# RxORA Provider Architecture — Architecture Decision Record

Status: Proposed
Phase: 3.13.8-A

## 1. Core decision

Separate provider credentials from model metadata.

A provider account has one ProviderConnection.

Multiple ModelCatalogEntry records can reference that connection.

A model record must not contain a duplicated provider API key.

## 2. Storage strategy

Keep the existing AIRegistry Durable Object and its current
deterministic identity.

Do not rename the Durable Object class.

Do not create a new production namespace in Phase A.

Add logically separate storage records using versioned key prefixes.

Proposed logical keys:

- providerConnection:v1:<connection-id>
- providerConnectionIndex:v1:<provider>
- modelCatalog:v1:<model-entry-id>
- modelCatalogIndex:v1:<connection-id>
- providerQuota:v1:<connection-id>:<scope>
- quotaReservation:v1:<connection-id>:<reservation-id>
- routerPolicy:v1:active
- routerActivity:v1:<bucket>:<request-id>
- migration:v1:<migration-id>

These records remain inside the existing Durable Object storage.

Use transactionSync() for related synchronous storage changes.
Do not await network operations inside a storage transaction.

## 3. ProviderConnection

Proposed fields:

- id
- provider
- encryptedCredential
- credentialAlgorithm
- accountMetadata
- accountFingerprint
- connectionStatus
- verificationMetadata
- quotaMetadata
- createdAt
- updatedAt
- lastVerifiedAt

The credential is encrypted server-side with AES-256-GCM.

The browser receives only safe connection metadata.

No API key or ciphertext is returned to the frontend.

Provider endpoints are selected from fixed backend adapters.

## 4. Credential identity

Different API keys from the same provider must remain separate
connections.

Models using the exact same API key for the same provider may
share one connection.

Do not merge credentials from different provider types.

Use a keyed HMAC fingerprint with domain-separated key derivation
for stable secret comparison.

Do not store plaintext API keys or ordinary unsalted hashes.

The migration must not log decrypted credentials or fingerprints.

## 5. ModelCatalogEntry

Proposed fields:

- id
- providerConnectionId
- providerModelId
- displayName
- source
- catalogVersion
- contextLength
- inputModalities
- outputModalities
- capabilities
- pricing
- billingClassification
- modelStatus
- experimental
- deprecatedAt
- priceVerifiedAt
- lastDiscoveredAt
- lastTestedAt
- qualityScore
- latencyMetrics

Catalog records contain metadata, not credentials.

A model must not be considered chat-compatible merely because
it appears in a provider's model list.

## 6. Billing classification

Allowed classification values:

- free_verified
- free_quota_limited
- trial_limited
- paid
- unknown
- deprecated
- disabled

Zero model-token price alone does not establish a free account.

A successful discovery request does not establish available quota.

An unknown or paid model is excluded from FREE_ONLY routing.

No automatic paid fallback is permitted.

## 7. Capability registry

Represent capabilities independently from model names.

Initial capability dimensions:

- textChat
- multilingual
- ArabicQuality
- reasoning
- vision
- documentUnderstanding
- pdf
- ocr
- audioInput
- audioOutput
- embeddings
- reranking
- functionCalling
- structuredOutput
- longContext
- coding
- translation
- summarization

Provider metadata can establish supported modalities and declared
features.

Measured quality, particularly Arabic quality, must come from
RxORA evaluation tests rather than assumptions based on model names.

Unknown capabilities remain unknown.

## 8. Provider adapters

Each adapter owns:

- fixed base URL
- credential verification
- model discovery
- catalog pagination
- pricing parsing
- account usage parsing
- quota parsing
- reset-time parsing
- provider-specific error classification
- chat completion format
- provider-specific request headers

No arbitrary base URL field is accepted from the owner interface.

## 9. Quota model

Quota records must identify:

- providerConnectionId
- scope
- limitType
- unit
- window
- remaining
- resetAt
- source
- confidence
- updatedAt

Possible scopes:

- key
- account
- organization
- project
- model

Possible units:

- requests
- tokens
- neurons
- credits

Possible windows:

- minute
- hour
- day
- month
- unknown

Missing reset information must remain unknown.

## 10. Atomic reservations

Quota reservations must execute through the Durable Object
coordination layer.

A reservation must be checked and committed atomically.

Do not assume upstream quota is perfectly synchronized with
RxORA's local reservation counters.

Provider-reported usage and RxORA reservations must be tracked
as distinct measurements.

## 11. Intelligent routing

Use deterministic task classification first.

Routing order:

1. task compatibility
2. billing eligibility
3. connection health
4. quota availability
5. model test status
6. measured quality
7. language support
8. context capacity
9. latency
10. failure history
11. cooldown and reset information

A model requiring vision cannot be selected for unsupported
image input.

A non-chat model cannot enter the chat candidate list.

No extra routing-model API call is required for basic classification.

## 12. Streaming

The current gateway uses non-streaming chat completion.

Streaming support is a separate capability.

Once output has been committed to the user, a fallback must not
silently duplicate or splice a second provider response.

## 13. Subscription compatibility

The architecture may carry future entitlement and budget metadata.

Phase 3.13.8 does not implement:

- Free subscription plans
- Plus plans
- Pro plans
- Telegram Stars
- payment transactions
- subscription pricing
- commercial usage limits

Premium access remains server-side and must not be inferred
from frontend state.

## 14. Decision summary

Keep the existing Durable Object.

Separate credentials, model catalog, quotas and router policy
as logical records.

Preserve Registry v2 throughout the migration window.

Do not introduce a new schema migration merely to rename or
restructure existing data.
