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
