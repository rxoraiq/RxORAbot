# Phase 3.13.9-B6 — Model Discovery and Catalog Synchronization Design

Date: 2026-12-12

Status: Proposed design for technical review. No B6 implementation,
production deployment, production data mutation, or Registry v2 migration
is authorized by this document.

Base: `main` at
`41d335054173d06cd618305d97112e38e46d5999`.

Depends on:
- Phase 3.13.9-B3 ProviderConnection management (PR #20).
- Phase 3.13.9-B4 ProviderPrincipal identity links (PR #21).
- Phase 3.13.9-B5A record contracts (PR #22).
- Phase 3.13.9-B5B atomic model/access persistence (PR #23).
- B5A/B5B status and cross-reference correction (PR #24).

## 1. Purpose

B6 introduces provider-specific model discovery and safe catalog
synchronization into the existing AIRegistry Durable Object.

It must keep two different questions separate:

1. What model definitions does a provider publish?
2. Which models has a specific ProviderConnection been verified as able
   to access?

A public catalog entry is not proof of access by a particular API key.
A model-list response is not proof of free entitlement, quota sufficiency,
capability testing, or safe routing eligibility.

The canonical entities remain:

- `ProviderModelDefinition`: one provider-wide definition for the exact
  `(provider, providerModelId)` identity.
- `ConnectionModelAccess`: one connection/model relationship, including
  availability and account-specific entitlement evidence.

The B6 discovery path must not collapse these entities or copy
connection-specific state into the global model definition.

## 2. Current repository baseline

The current `main` branch already contains:

- Eight fixed provider IDs in `cloudflare/ai-gateway/src/core.js`:
  `openai`, `groq`, `deepseek`, `openrouter`, `together`, `mistral`,
  `zai`, and `cloudflare`.
- Fixed provider base URLs. User input must never be accepted as an
  outbound provider URL.
- Owner-only ProviderConnection save/list/delete routes and
  ProviderPrincipal save/list/link/unlink routes.
- Strict versioned record validators in `registry-foundation.js`.
- `ProviderModelDefinition` and `ConnectionModelAccess` record families.
- B5B uniqueness and referential-integrity checks.
- Generic registry record get/put/delete/list and index rebuild operations.
- A registry page-size ceiling of 200 and a registry storage-record limit
  of 5,000.
- The legacy Registry v2 model/chat path, which remains in service and
  must not be silently replaced by B6.

No owner-facing provider model discovery route or provider catalog
synchronization workflow exists in the current Worker source.

The current `ProviderModelDefinition` schema requires:

- `id`, `provider`, and `providerModelId`;
- `displayName`, `discoverySource`, and `catalogVersion`;
- `contextLength`, input/output modalities, and declared capabilities;
- capability-evidence references and public-pricing evidence;
- lifecycle status and first/last discovery timestamps.

The current discovery-source enum is limited to:

- `provider_api`
- `public_catalog`
- `validated_metadata`

The current `ConnectionModelAccess` schema permits `unknown` as the safe
default. A non-unknown availability state requires an explicit source and
discovery timestamp.

## 3. B6 scope boundaries

B6 is limited to:

- fixed-endpoint provider model listing;
- bounded parsing and normalization of provider model metadata;
- global ProviderModelDefinition upsert;
- connection-specific access recording only where the provider's documented
  response scope supports it;
- owner-only discovery and catalog-list routes;
- safe pagination, idempotency, and tests.

B6 does not implement:

- chat routing or model ranking;
- automatic model activation or default-model selection;
- FREE_ONLY admission or paid/free policy changes;
- account-plan or trial inference;
- ProviderQuota observation or quota-bucket creation;
- QuotaReservation or atomic request reservations;
- provider API key creation, rotation, or secret provisioning;
- automatic provider account/principal inference;
- Mini App UI integration;
- model capability benchmarking or Arabic-quality evaluation;
- Registry v2 migration or Durable Object namespace/migration changes;
- Worker deployment or production traffic changes.

## 4. Provider endpoint evidence and rollout eligibility

Provider endpoints must be explicit per adapter. Do not construct a
catalog endpoint by blindly appending `/models` to the chat-completion
base URL. DeepSeek's documented discovery endpoint, for example, is at
the API root `/models`, while its current chat base URL contains `/v1`.

The endpoint matrix below records what the official documentation
supports as of 2026-12-12. A field not present in a provider response
must remain unknown rather than being inferred from the model name.

| Provider | Documented model listing/search endpoint | Catalog data documented | B6 decision |
|---|---|---|---|
| OpenAI | `GET https://api.openai.com/v1/models` | Model ID, owner, creation time, and optional shutdown date. The list is described as currently available models; it does not provide complete modality, context, or pricing metadata. | B6.1 candidate. Treat only fields actually returned as known. |
| Groq | `GET https://api.groq.com/openai/v1/models` | Model ID, owner, creation time, active state, context window, and maximum completion tokens where present. | B6.1 candidate. Use the authenticated list result; do not invent unsupported capabilities or pricing. |
| DeepSeek | `GET https://api.deepseek.com/models` | Model ID, display name, owner, context window, maximum output, input/output modalities, effort information, and API capability metadata where returned. | B6.1 candidate. Use the API-root `/models` path, not `/v1/models`. |
| Mistral | `GET https://api.mistral.ai/v1/models` | Models available to the user; model cards include IDs, names, context limits, deprecation metadata, modalities, and explicit capability fields. | B6.1 candidate. Availability can be connection-scoped when returned by the authenticated endpoint. |
| Together AI | `GET https://api.together.ai/v1/models` | Official OpenAI-compatibility documentation lists `models.list` as supported. The serverless catalog separately publishes model IDs and metadata. | Deferred pending a separate base-URL decision: current RxORA `core.js` uses `api.together.xyz`, while current official Together documentation specifies `api.together.ai`. Do not silently change the existing chat endpoint in B6. |
| OpenRouter | `GET https://openrouter.ai/api/v1/models?offset={n}&limit={n}` | Global catalog metadata includes architecture/modalities, context length, pricing, supported parameters, provider information, and expiry metadata. `offset` and `limit` pagination are documented; `limit` is capped at 1,000. | B6.2 catalog-only source. It must not create or update ConnectionModelAccess merely because a model appears in the global catalog. |
| Cloudflare Workers AI | `GET https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/models/search` | Account-scoped model search by name or description. Requires an accepted Workers AI/API token permission. It is a search endpoint, not evidence of a complete list or account entitlement for every model. | Deferred. The current Worker reads `CLOUDFLARE_ACCOUNT_ID`, but current Wrangler configuration does not define a per-connection account context. A safe multi-account binding and complete-catalog strategy must be designed first. |
| Z.AI | No dedicated model-list operation was found in the current official published OpenAPI specification reviewed for B6. The specification includes model identifiers in chat-completion schemas, but that is not a dynamic model-list endpoint. | Static schema metadata only; no verified authenticated listing operation in the reviewed spec. | Deferred from automated discovery. Do not call an undocumented `/models` path. A future adapter requires an official documented listing contract. |

### 4.1 First implementation cohort

Subject to owner acceptance of this design, B6.1 should begin with:

- OpenAI
- Groq
- DeepSeek
- Mistral

B6.2 may add the OpenRouter global catalog as a separate
`public_catalog` source, without connection access inference.

Together AI remains blocked until its existing `api.together.xyz` versus
official `api.together.ai` base-URL difference is resolved in a separate
reviewed decision. Cloudflare and Z.AI remain deferred under the conditions
above.

This staged plan does not remove any provider from the existing provider
allowlist or alter the legacy chat path.

## 5. Provider adapter contract

Each provider adapter must declare:

- fixed provider ID;
- exact fixed HTTPS catalog endpoint and supported query parameters;
- authentication scheme;
- listing scope: `connection`, `public_catalog`, or `account_search`;
- pagination mode and maximum page size, if documented;
- response schema and maximum response size;
- provider-specific normalization rules;
- whether the endpoint can support connection-scoped availability;
- documented lifecycle/deprecation signals.

The adapter must not accept a base URL, arbitrary path, arbitrary header,
or redirect target from an owner request.

The Worker must derive the provider from the stored ProviderConnection.
The owner request supplies only a validated connection ID and, when the
adapter supports it, a bounded pagination cursor/offset.

The adapter must use the encrypted credential stored on the
ProviderConnection. Decryption occurs only inside the Worker using
`VAULT_ENCRYPTION_KEY`. Plaintext credentials must not be returned,
persisted, logged, or included in errors.

Catalog endpoint configuration must be separate from chat-completion
endpoint construction. Do not assume that the provider's chat base URL
and catalog URL share the same path prefix.

## 6. Owner-facing route proposal

All routes must call the existing Telegram owner authorization before
reading the request body or accessing provider credentials.

Proposed routes:

### `POST /owner/provider-model-definitions/discover`

Allowed input:

- `providerConnectionId` — required, validated opaque connection ID;
- optional bounded pagination cursor/offset only for an adapter that
  documents pagination.

The provider ID and outbound endpoint are resolved from the stored
connection and fixed adapter registry. The request cannot contain an
API key, account ID, base URL, endpoint, arbitrary query string, or
provider-supplied headers.

Response summaries may include:

- run outcome: `completed`, `partial`, or `failed`;
- provider ID and connection ID;
- discovered, created, updated, and unchanged counts;
- sanitized provider error code, if any;
- next cursor, if the adapter supports resumable pagination.

No raw provider response or credential material is returned.

### `POST /owner/provider-model-definitions/list`

Provides bounded cursor-paginated model-definition summaries. It may
filter by a validated provider ID. It must not expose encrypted
credentials, credential fingerprints, or provider account identifiers.

### Access summary

ConnectionModelAccess listing may be added as a separately reviewed
route or included as a safe nested summary only after its pagination
and privacy behavior are specified. It must never mix global model
metadata with connection-specific entitlement evidence.

## 7. Normalization into ProviderModelDefinition

For each provider response:

- Preserve the exact provider model ID, including case and punctuation.
- Map display name only from an explicit provider name/title field.
  If absent, use the exact model ID as the neutral display fallback.
- Map context length only from an explicit integer field; otherwise
  store `null`.
- Map modalities only from explicit provider modality metadata.
- Map declared capabilities only from explicit provider capability
  fields or a documented modality mapping.
- Never infer `ArabicQuality` from a model name, vendor, language list,
  or marketing description.
- Do not create capability-evidence references without corresponding
  evidence records.
- Store public pricing only when source, currency, unit, input price,
  output price, checked time, expiry, and HTTPS source reference satisfy
  the existing record contract.
- Keep provider prices as public pricing observations. A zero value is
  not proof of account-specific free entitlement.
- Use `catalogVersion` supplied by the source when it is documented.
  Otherwise use an RxORA adapter-contract marker such as
  `rxora-adapter-v1`; do not claim that it is an upstream catalog version.
- Preserve the original `firstDiscoveredAt` on updates and advance
  `lastDiscoveredAt` monotonically.
- Set lifecycle to `deprecated` only when the provider explicitly
  declares deprecation/expiry or a documented lifecycle rule supports it.
- Do not set a model to `disabled` merely because it was absent from a
  partial, failed, paginated, filtered, or otherwise incomplete sync.
- Do not populate `lastTest` or `lastTestedAt` from discovery. Discovery
  is not an inference test.

Unknown or omitted fields remain unknown. Empty modality/capability
arrays mean no metadata was supplied; they must not be interpreted as
proof that a modality or capability is unsupported.

## 8. ConnectionModelAccess rules

Global catalog discovery and per-connection access discovery are
independent operations.

For a documented authenticated endpoint that returns the models
available to the specific connection, a returned model may create or
update a ConnectionModelAccess record with:

- `availability: available`;
- `accessSource: provider_api`;
- `lastDiscoveryAt` set to the observed time;
- `entitlementStatus: unknown`;
- `billingEvidence: null`;
- `lastTest: null`;
- `lastTestedAt: null`.

This records only the provider's documented availability result. It
does not establish billing tier, plan, free quota, paid-overage behavior,
or routing eligibility.

For a public/global catalog source such as OpenRouter, do not create
or modify ConnectionModelAccess from the global listing.

Do not mark missing models as `unavailable` unless the endpoint is
documented as a complete authoritative connection-specific enumeration,
all pages were successfully collected, and the adapter can prove that
the omission has the intended meaning. The initial B6 implementation
should prefer leaving existing access state unchanged when a model is
absent from a listing.

Discovery must never set `free_verified` or `free_quota_limited`, create
ProviderQuota or QuotaBucketBinding records, or infer shared quota from
ProviderPrincipal links.

## 9. Atomic catalog persistence

B6 should add a dedicated internal AIRegistry batch-upsert operation
rather than calling the generic `/registry/v1/record/put` once per model
and relying on a client-side read-then-write sequence.

Proposed internal operation:

`POST /registry/v1/provider-model-definitions/upsert-batch`

Requirements:

- Accept a bounded batch of at most 200 validated model definitions.
- Require the records in one batch to belong to one provider.
- Reject duplicate `(provider, providerModelId)` pairs within the same
  input batch.
- Scan or resolve against validated canonical records under the
  existing 5,000-record registry bound.
- Match records by exact `(provider, providerModelId)`, not display
  name, alias, or provider connection.
- Preserve the existing canonical record ID and `firstDiscoveredAt`
  when updating an existing model.
- Reject changes to an existing provider/model natural identity.
- Reject or ignore stale observations whose discovery timestamp is
  older than the stored `lastDiscoveredAt`.
- Update derived indexes and canonical records in the same
  `transactionSync()` transaction.
- If any record in the batch fails validation or identity checks,
  roll back the entire batch.
- Perform no network request or awaited operation inside the
  transaction.
- Keep the B5B duplicate-identity invariant as a final storage guard.

ConnectionModelAccess writes remain separate validated operations and
must continue to pass B5B referential-integrity checks.

For catalog pagination, persist each complete validated page atomically.
A failed page must not be reported as a successful completed sync.
Repeated discovery must be idempotent. Previously saved model definitions
must not be deleted because a later listing is incomplete or omits them.

## 10. Request, response, and resource safety

Proposed initial implementation limits:

- Per-provider request timeout: 20 seconds.
- Maximum catalog response body: 2 MiB per page.
- Maximum page size requested from a provider: 200 where supported.
- Maximum provider model records processed per sync invocation: 5,000.
- Sequential provider page requests; no unbounded parallel fan-out.
- No automatic retry of 401, 403, or 429 responses.
- At most one bounded retry for an explicitly transient network/5xx
  failure only when the adapter's policy permits it.
- Do not sleep for long provider-supplied retry windows inside a
  Worker invocation; return a sanitized retry-later status.
- Reject redirects using `redirect: error`.
- Require successful HTTP status and JSON content type.
- Validate the response shape, item count, model IDs, strings, arrays,
  numbers, URLs, and timestamps before persistence.
- Do not log response bodies, Authorization headers, API keys,
  ciphertexts, fingerprints, account IDs, or raw provider errors.

A provider response exceeding the byte, page, or record limit produces
a `partial`/`failed` result. It must never trigger deletion or mass
deprecation of unseen models.

The current provider-response reader has a 96 KiB general limit. B6
must introduce a dedicated, bounded catalog response reader rather
than raising the limit for unrelated chat/probe responses.

## 11. Test and acceptance requirements

All network tests use mocked `fetch`; no live API key is required.

Tests must cover:

### Adapter behavior

- exact endpoint and HTTP method for every enabled provider;
- bearer authentication without exposing the key;
- fixed origin/path and rejection of caller-supplied URL/path;
- provider-specific response schemas and normalization;
- exact case-sensitive model IDs;
- provider-specific pagination and continuation behavior;
- absent optional metadata remaining unknown;
- explicit lifecycle/deprecation metadata only.

### HTTP and hostile response behavior

- 401 and 403 responses;
- 429 and rate-limit response headers;
- 5xx errors and network failures;
- timeout and abort;
- redirect rejection;
- non-JSON content type;
- malformed JSON;
- invalid model IDs and invalid metadata types;
- oversized body;
- duplicate entries and repeated pages;
- pagination cursor loops;
- record and page limits.

### Storage behavior

- exact `(provider, providerModelId)` deduplication;
- same model ID under different providers remains distinct;
- stable internal ID across repeated syncs;
- immutable natural identity;
- stale discovery cannot overwrite newer metadata;
- invalid batch causes no partial canonical/index writes;
- indexes remain rebuildable;
- connection/model references remain valid;
- global public catalog does not write connection access;
- authenticated connection list writes availability only when
  documented scope supports that interpretation;
- access entitlement remains unknown after discovery;
- absence from partial sync does not disable or delete records.

### Security and compatibility

- only owner-authorized routes perform discovery;
- ordinary Telegram users cannot trigger provider listing;
- no API key/ciphertext/fingerprint appears in response or logs;
- existing ProviderConnection and ProviderPrincipal behavior remains;
- legacy Registry v2 reads and chat behavior remain unchanged;
- no model becomes active/default automatically;
- no discovery result is admitted to FREE_ONLY.

GitHub Actions must run root tests, root build, AI Gateway tests, and
the pinned Wrangler dry-run on Ubuntu with Node.js 22. Termux runs
the root/Gateway tests and Vite build; Wrangler dry-run remains a
GitHub Actions validation because Android `workerd` compatibility
is not assumed.

## 12. Operational prerequisites and blockers

The following must be separately reviewed before production rollout:

1. **Provider fingerprint key declaration:** B3/B4 owner connection and
   principal save routes require `PROVIDER_FINGERPRINT_KEYRING`, while
   current `wrangler.jsonc` required-secret declarations and the
   deployment workflow preflight list only `OWNER_TELEGRAM_IDS` and
   `VAULT_ENCRYPTION_KEY`. Align the declaration/preflight and verify
   secret provisioning separately. Never print or commit the secret.

2. **Together base URL:** current RxORA provider configuration uses
   `https://api.together.xyz/v1`, while current official Together
   OpenAI-compatibility documentation specifies
   `https://api.together.ai/v1`. Resolve this in a dedicated,
   reviewed compatibility change before Together discovery or any
   chat base-URL change.

3. **Cloudflare account context:** the current Worker code reads
   `CLOUDFLARE_ACCOUNT_ID`, but current Wrangler configuration does
   not define a per-ProviderConnection account binding. A global account
   variable must not silently attribute models to multiple unrelated
   connections. Cloudflare discovery remains deferred until account
   context and token permissions are explicitly represented and tested.

4. **Z.AI listing contract:** automated discovery remains deferred
   until an official documented list operation is available and its
   response and pagination semantics can be tested.

5. **Production code/version state:** no Worker deployment or production
   Registry v2 migration is included in B6 design. B3/B4/B5 code and
   required secrets must be independently reviewed and deployed through
   the existing release gates before owner discovery routes can be used
   in production.

6. **Legacy Registry v2:** it remains readable. Do not migrate, delete,
   rewrite, or infer account entitlement from legacy `billingTier`
   during B6.

## 13. Rollout sequence

- B6-D: review and accept this design contract.
- B6.1: implement the first authenticated provider adapter cohort
  (OpenAI, Groq, DeepSeek, Mistral), canonical batch persistence,
  owner routes, and mock-based tests in a separate code PR.
- B6.2: add OpenRouter as a public/global catalog source with explicit
  offset/limit pagination; do not treat it as connection availability.
- Follow-up: resolve Together's base URL, Cloudflare account context,
  and Z.AI's documented discovery interface before adding those adapters.
- Only after separately accepted code PRs, CI, backup, staging, rollback,
  and owner authorization gates may a production release be considered.

Each implementation phase must have its own reviewed PR. A successful
model discovery test does not authorize Worker deployment or production
data migration.

## 14. Official provider documentation reviewed

The following official sources informed the adapter matrix. Endpoint
contracts must be rechecked before each adapter implementation because
provider APIs and model metadata can change.

- OpenAI Models API:
  https://developers.openai.com/api/reference/resources/models/methods/list
- Groq API Reference — List Models:
  https://console.groq.com/docs/api-reference
- DeepSeek Lists Models:
  https://api-docs.deepseek.com/api/list-models/
- Mistral Models endpoint:
  https://docs.mistral.ai/api/endpoint/models
- Together AI OpenAI compatibility:
  https://docs.together.ai/docs/inference/openai-compatibility
- Together AI serverless model catalog:
  https://docs.together.ai/docs/serverless/models
- OpenRouter model catalog API:
  https://openrouter.ai/docs/api/api-reference/models/get-models
- Cloudflare AI Model Search API:
  https://developers.cloudflare.com/api/ai/models/methods/list/
- Z.AI published OpenAPI specification:
  https://docs.z.ai/openapi.json
- Z.AI documentation index:
  https://docs.z.ai/llms.txt

No provider credentials or live model-list calls were used in this
design review.

## 15. Implementation-critical review clarifications

This section records the implementation constraints identified by the
repository-level design review. It supplements Sections 5–11 and is
binding for B6.1/B6.2 implementation. It does not authorize deployment.

### 15.1 Preserve existing registry identity and storage invariants

The current registry storage families use different key structures:

- `ProviderModelDefinition` is stored by its internal `id`.
- `ConnectionModelAccess` is stored by the composite
  `(providerConnectionId, providerModelDefinitionId)` key.
- The current model index groups model definitions by provider; it is
  not a direct unique index on `providerModelId`.
- B5B enforces exact provider/model natural-identity uniqueness and
  globally unique immutable `ConnectionModelAccess.id` values.

The B6 batch-upsert operation must therefore:

1. Validate the entire incoming batch before entering the transaction.
2. Reject duplicate `(provider, providerModelId)` tuples inside the
   incoming batch.
3. In one `transactionSync()` operation, read and validate the existing
   model-definition family once, enforcing the existing 5,000-record
   ceiling.
4. Build an exact tuple lookup using an unambiguous representation such
   as `JSON.stringify([provider, providerModelId])`. Do not construct
   tuple keys by concatenating unescaped provider/model strings with a
   delimiter.
5. Reuse the existing canonical internal `id` and
   `firstDiscoveredAt` when the natural identity already exists.
6. Generate an internal ID only for a genuinely new natural identity.
   `crypto.randomUUID()` is compatible with the current `SAFE_ID`
   character/length contract. Check the generated ID for collision
   before writing; a collision must fail safely without partial writes.
7. Update the in-memory identity map as new records are staged so that
   a duplicate cannot be introduced later in the same batch.
8. Apply canonical writes and all derived-index changes within the
   same transaction. No `fetch`, network operation, `await`, or other
   asynchronous operation may occur inside `transactionSync()`.

The batch implementation must preserve the B5B invariant without
repeating a full 5,000-record uniqueness scan independently for every
one of up to 200 records. A single validated snapshot and exact
in-memory identity map should provide the batch lookup; the final
storage checks must still reject any duplicate identity.

For `ConnectionModelAccess`, the composite storage identity must remain
the exact connection/model pair. When updating an existing pair, retain
its existing `id`. When creating a new pair, generate a safe unique ID
and enforce the existing global-ID and reference checks. The provider
of the referenced connection and model must still match.

### 15.2 Non-destructive metadata merge for existing model definitions

The normalization rules in Section 7 apply differently to new records
and existing records.

For a new model definition:

- Missing `contextLength` is `null`.
- Missing modality/capability metadata uses the schema's empty-array
  representation.
- Missing pricing/capability evidence is represented as no evidence.
- The local adapter-version marker may be used when the upstream
  version is not documented.

For an existing model definition:

- A field omitted by the latest provider response must not erase a
  previously known value.
- Missing context metadata must not replace a previously known context
  length with `null`.
- Missing or non-informative modality/capability metadata must not
  replace previously known non-empty arrays with empty arrays.
- Missing pricing/capability evidence must not erase previously stored
  evidence merely because the latest endpoint did not return it.
- An absent upstream catalog version must not downgrade an existing
  documented version to the local adapter marker.
- Existing lifecycle state must not be reset or reactivated because a
  response omitted lifecycle fields.
- A value may be cleared or replaced only when the adapter has an
  explicit, documented source signal whose meaning supports that change.

The merge must preserve `firstDiscoveredAt` and update
`lastDiscoveredAt` monotonically. Stale observations must not overwrite
newer stored metadata. Evidence freshness remains a separate decision:
preserving historical evidence does not make expired evidence current.

### 15.3 Non-destructive ConnectionModelAccess updates

The defaults in Section 8 are initialization defaults, not values to
blindly rewrite on every discovery.

For a newly created access record, the safe initial billing/test state
is:

- `entitlementStatus: unknown`;
- `billingEvidence: null`;
- `lastTest: null`;
- `lastTestedAt: null`.

When an existing access record is refreshed by discovery, discovery
must not erase independent evidence already stored by another reviewed
workflow. Unless a separate validated billing/test workflow explicitly
updates that evidence, preserve:

- `entitlementStatus`;
- `billingEvidence`;
- `lastTest`;
- `lastTestedAt`;
- `accessExpiresAt`;
- the existing access record `id`.

Discovery may update the observation fields it actually establishes:
`availability`, `accessSource`, and `lastDiscoveryAt`.

The value `availability: available` has a deliberately narrow meaning:
the exact model identifier was returned by an authenticated endpoint
whose documented response scope is specific to the ProviderConnection
being checked. It means “listed as available by that provider endpoint
at this observation time.” It does not mean:

- a chat-completion request was successfully tested;
- every operation or modality is supported;
- the account has free entitlement;
- quota is sufficient;
- the model is eligible for routing or automatic activation.

If a provider endpoint cannot establish connection-scoped availability,
it must not create or promote a ConnectionModelAccess record from that
response. A public/global catalog never establishes connection access.

Absence from a partial or non-authoritative listing must not change
existing access to `unavailable`.

### 15.4 Provider-global versus account-specific model scope

`ProviderModelDefinition` is a provider-wide record. It must not become
a container for account-private model metadata merely because an
authenticated connection can see that model.

Each adapter must classify returned entries using documented response
fields into:

- provider-global model definitions suitable for the shared provider
  catalog; or
- account/organization/project-specific entries that cannot safely be
  represented as a provider-wide definition under the current schema.

Account-specific or private/fine-tuned entries must be skipped from the
shared `ProviderModelDefinition` catalog or held in a non-published
review-only result until an appropriately scoped schema is designed.
Do not place raw account identifiers into model records, logs, or
owner responses.

This requirement is particularly important for response variants such
as Mistral's documented `BaseModelCard | FTModelCard`. The adapter must
define and test how fine-tuned entries are treated. It must also treat
ownership/scope fields conservatively: an undocumented or ambiguous
scope must not be silently classified as provider-global.

Tests must cover global base models, account-specific/fine-tuned models,
ambiguous ownership metadata, and the absence of cross-connection
exposure.

### 15.5 Explicit byte limits for the internal batch RPC

The existing `readRegistryInternalBody()` helper currently parses JSON
directly. It does not provide the bounded streaming byte reader needed
for a model batch.

B6 must not reuse that unbounded parsing path for the new batch route.

Add a dedicated internal batch reader that:

- requires JSON content type;
- rejects an excessive declared `Content-Length` early;
- reads the request stream incrementally;
- cancels the stream as soon as the configured maximum is exceeded;
- rejects malformed JSON and non-object payloads;
- enforces a maximum serialized batch body of 2 MiB;
- enforces no more than 200 model definitions per batch.

The Worker must apply the same serialized-byte limit before sending the
internal Durable Object request. A 200-record batch that exceeds the
byte limit must fail before any storage transaction begins.

Keep the existing owner request-body limit and the general provider
response limit unchanged. The dedicated provider catalog response
reader remains separately bounded at 2 MiB per page.

### 15.6 Total discovery-run budget and resumable pagination

The 20-second provider-page timeout is a per-request timeout, not a
complete invocation budget.

B6 should define an overall discovery-run wall-clock budget of 30 seconds, in addition to the per-provider-request timeout and the
5,000-record ceiling.

Before starting another provider page, the Worker must check the
remaining run budget. If the budget is exhausted, return `partial`
with a validated continuation cursor when the provider documents
resumable pagination. Do not wait for long provider-supplied retry
windows inside a Worker invocation.

Each adapter must explicitly declare whether its documented endpoint
supports cursor, offset, or no pagination. Do not invent cursor
parameters for providers that do not document them. For a provider
without documented pagination, process only the bounded response it
actually returns; an oversized or incomplete response must not be
treated as a complete catalog.

### 15.7 Page completion and partial persistence semantics

A provider page must be fully parsed, schema-validated, and normalized
before its persistence operation begins.

The model-definition batch is committed atomically. Any invalid model,
identity conflict, or index failure rolls back the entire model batch
for that page.

Where connection-scoped access writes are applicable, their outcome
must be tracked separately from global model-definition persistence.
A page is reported as fully completed only after all required writes
for that page have succeeded.

If model definitions were committed but one or more corresponding
access writes failed:

- return `partial`, not `completed`;
- report model-definition counts and access-write counts separately;
- do not advance the continuation cursor beyond the incomplete page;
- allow that same page to be safely retried;
- ensure repeated model and access upserts remain idempotent;
- do not delete, deactivate, or downgrade records as compensation.

For a public/global catalog with no access writes, successful atomic
model-definition persistence is sufficient to complete the page.

### 15.8 OpenRouter full-catalog query behavior

The OpenRouter Models API documents `offset` and `limit` pagination.
Its `limit` maximum is 1,000. The API also documents
`output_modalities`, whose default is `text` and which accepts `all`.

For B6.2, if the purpose is to synchronize the full public catalog,
the adapter must explicitly request `output_modalities=all` and use
bounded `offset`/`limit` values no greater than the RxORA page ceiling.

If the adapter intentionally requests only a subset, that subset must
be declared in the sync result and must not be represented as a
complete provider catalog.

A zero price in public catalog metadata remains a pricing observation;
it is not account-specific free entitlement evidence.

### 15.9 Additional B6 acceptance tests

In addition to Section 11, tests must prove:

- updating an existing model with omitted metadata preserves known
  metadata and evidence;
- creating a new model initializes unknown metadata safely;
- a provider response cannot erase existing access billing evidence;
- a provider response cannot erase existing model-test evidence;
- existing model-definition and access IDs remain stable across syncs;
- generated IDs satisfy the existing ID contract and collisions fail
  safely;
- batch natural-identity lookup is bounded and does not repeat a full
  registry scan for every record;
- account-specific/fine-tuned entries cannot leak into the global
  provider catalog;
- `availability: available` does not set test, billing, free, quota,
  or routing eligibility;
- internal batch JSON exceeds neither the body-byte nor record limit;
- total run-budget exhaustion returns a resumable partial result;
- OpenRouter requests `output_modalities=all` for full-catalog mode;
- no undocumented pagination parameter is sent to any provider;
- a failure in access persistence leaves the page resumable and does
  not report the whole page as completed.

These clarifications are documentation-level acceptance requirements.
They do not change existing Registry v2 data, existing provider
endpoints, Durable Object migrations, production secrets, or deployed
Worker behavior.

B6.1 remains a separate reviewed implementation PR. B6.2 remains
separate. No implementation, deployment, migration, production write,
or merge is authorized by this addendum.
