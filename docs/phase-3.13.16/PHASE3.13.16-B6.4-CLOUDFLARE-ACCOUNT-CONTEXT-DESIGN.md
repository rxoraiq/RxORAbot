# Phase 3.13.16 — B6.4 Cloudflare Workers AI account context and catalog design

Date: 2026-12-14

Status: Proposed design for technical review. This document does not implement a provider adapter, write production data, provision secrets, deploy a Worker, or authorize a Registry v2 migration.

Base: `main` after B6.1, B6.2, B6.3, the provider fingerprint keyring readiness fix, Together API host alignment, root CI lockfile hardening, and Together owner UI controls.

Depends on:
- Phase 3.13.9-B2 provider identity/fingerprint primitives.
- Phase 3.13.9-B3 ProviderConnection lifecycle.
- Phase 3.13.9-B4 ProviderPrincipal identity links.
- Phase 3.13.9-B5A/B5B record contracts and atomic persistence.
- Phase 3.13.9-B6 model discovery contract.
- B6 implementation through B6.3.

## 1. Purpose

Add a safe design for Cloudflare Workers AI model catalog discovery without confusing multiple Cloudflare accounts or treating a catalog search as proof of model invocation, billing entitlement, quota, or routing eligibility.

The existing code has a single global `CLOUDFLARE_ACCOUNT_ID` environment variable in the legacy Registry v2 chat/probe path. A ProviderConnection currently represents an encrypted provider credential but does not retain the Cloudflare account context needed to make an account-scoped catalog request.

A global account identifier must not be silently applied to multiple Cloudflare ProviderConnections. B6.4 therefore separates:

1. the credential/token belonging to one ProviderConnection;
2. the Cloudflare account context selected for that connection;
3. the account-scoped model-search response;
4. the global ProviderModelDefinition catalog;
5. the separate ConnectionModelAccess, billing, test, quota and routing evidence.

## 2. Official API contract reviewed on 2026-12-14

Official endpoint:
- Method: `GET`
- URL: `https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/models/search`
- Path parameter: `account_id` (required).
- Purpose: search Workers AI models by name or description.
- Authorization: `Authorization: Bearer <API_TOKEN>`.

The official OpenAPI reference documents these query parameters:
- `per_page`: integer, minimum 1, default 100.
- `page`: integer, minimum 1, default 1.
- `task`: string filter.
- `author`: string filter.
- `source`: numeric filter.
- `hide_experimental`: boolean filter.
- `search`: string search term.
- `include_deprecated`: boolean filter.
- `format`: only the `openrouter` value is documented and changes the response shape.

The standard 200 response is a Cloudflare envelope with `success`, `result` (array), `errors`, and `messages`. The current public OpenAPI schema types each result item only as a generic object; it does not publish required item properties in the operation schema. A different marketplace response is available when `format=openrouter` is used.

Accepted API-token permissions listed by the endpoint include:
- `Workers AI Metadata Read`
- `AI Search Index Engine`
- `Auto Rag Write Run Engine`
- `Workers AI Write`
- `Workers AI Read`

Least-privilege recommendation for this read-only catalog operation: use a token scoped to the intended account with `Workers AI Metadata Read`, provided it is sufficient for the account's configuration. Do not request broader permissions by default.

Official references:
- Cloudflare Model Search API: https://developers.cloudflare.com/api/ai/models/methods/list/
- Cloudflare Models API overview: https://developers.cloudflare.com/api/ai/models/
- Cloudflare Workers AI model catalog: https://developers.cloudflare.com/workers-ai/models/

## 3. Important contract limitation: model item schema

The current official operation schema describes `result` as an array of generic objects. It does not specify the item fields needed to safely normalize a ProviderModelDefinition, such as a stable model ID, display name, task, source, context length, modalities, or lifecycle dates.

Therefore, the implementation MUST NOT guess item field names or infer metadata from a model ID or marketing description.

Before enabling persistence, the adapter contract must be closed by either:
1. a more specific official Cloudflare model-item schema; or
2. a representative, authorized, sanitized response captured from the documented endpoint and cross-checked against the current Workers AI catalog.

Until that evidence is accepted, the endpoint can be researched but no Cloudflare model response may be normalized or persisted.

Unknown fields remain unknown. Do not infer model capabilities, context length, supported modalities, lifecycle, price, free entitlement, or quota.

## 4. Per-connection account context

### 4.1 Storage proposal

Extend the version-1 ProviderConnection record additively with an optional, provider-specific encrypted context object:

```json
{
  "providerContext": {
    "kind": "cloudflare_account",
    "encryptedAccountId": {
      "algorithm": "AES-256-GCM",
      "iv": "<base64>",
      "ciphertext": "<base64>"
    }
  }
}
```

This is a logical schema example only. No account ID or ciphertext is included in this design.

Requirements:
- Accept this context only for `provider: cloudflare`.
- Validate the submitted account ID as exactly 32 hexadecimal characters before encryption.
- Encrypt the account ID inside the Worker using the existing `VAULT_ENCRYPTION_KEY` and AES-256-GCM.
- Persist only the encrypted envelope; never persist or log the raw account ID.
- Never expose the encrypted envelope or plaintext account ID in public ProviderConnection summaries.
- Public owner summaries may return only a boolean such as `accountContextConfigured`.
- Keep the existing credential fingerprint keyring independent from the vault encryption key.
- Do not use the single global `CLOUDFLARE_ACCOUNT_ID` secret as the context for a selected ProviderConnection.
- No new global account variable, caller-supplied URL, caller-supplied path, or caller-supplied outbound header is accepted.

### 4.2 Save/update semantics

The owner-only ProviderConnection save route remains the only write path.

Proposed input:
- `provider`
- `apiKey`
- optional `id`
- `accountId` only when `provider === cloudflare`

Rules:
- A new Cloudflare ProviderConnection requires an explicit `accountId`.
- Supplying `accountId` for another provider is rejected.
- If the exact existing Cloudflare credential is unchanged and `accountId` is omitted, preserve the existing encrypted account context.
- When the Cloudflare credential is changed, require the owner to supply the account ID again; re-encrypt it and clear existing ProviderPrincipal links according to the current B3 credential-change behavior.
- An existing Cloudflare connection without account context remains a valid legacy ProviderConnection but cannot run Cloudflare catalog discovery until the owner updates it with an explicit account ID.
- Use the existing expected-`updatedAt` concurrency check. A stale update must fail without overwriting newer credentials or context.
- The API token and account ID are write-only. Neither is returned to the Mini App.

### 4.3 Identity boundary

The encrypted account context identifies which account path is queried. It is not, by itself, a verified ProviderPrincipal, account ownership attestation, billing entitlement, or proof that multiple connections share quotas.

ProviderPrincipal linking remains a separate explicit identity operation. Do not create a ProviderPrincipal implicitly from an account ID supplied during connection save.

## 5. Discovery adapter behavior

After the model-item response schema is accepted, a Cloudflare adapter may be added to the existing owner-authorized `POST /owner/provider-model-definitions/discover` operation.

The adapter must:
- Resolve provider and encrypted credential from the selected ProviderConnection.
- Decrypt the selected connection's `encryptedAccountId` only inside the Worker.
- Build the fixed URL `https://api.cloudflare.com/client/v4/accounts/{decrypted_account_id}/ai/models/search`.
- Send a Bearer token from that same ProviderConnection.
- Use only documented query parameters. Do not send `format=openrouter` in the canonical RxORA model-definition path.
- Require an HTTP success response, JSON content type, Cloudflare `success === true`, and a valid `result` array.
- Reject redirects, apply `cache: no-store`, enforce a 20-second request timeout, 2 MiB response limit and the existing 30-second invocation budget.
- Bound page size and total records under the existing 5,000-record registry ceiling.
- Treat pagination as incomplete if the documented response or validated SDK contract cannot establish that all pages were read. Do not mark the catalog complete merely because one request returned successfully.
- Validate a complete page before beginning that page's atomic persistence.
- Persist each complete page through the existing provider-model-definition batch operation.
- Return `partial` on time, page, byte or record limits; preserve idempotent retry behavior and never delete/deprecate models merely because they were absent from a partial response.
- Sanitize provider errors. Never return account IDs, API tokens, ciphertext, raw provider errors, or full upstream response bodies.

The exact pagination completion algorithm must be confirmed against the official SDK pagination behavior and a sanitized response sample. Although `page` and `per_page` are documented, the public response schema does not currently describe a `result_info` object or a `total_pages` field. Do not assume those fields exist.

## 6. Catalog scope versus connection access

The endpoint is account-scoped model search. Its documented purpose is model catalog search, not an inference test.

A successful response MUST NOT:
- create or update ConnectionModelAccess records;
- set `availability: available` as proof that a model can be invoked by the token;
- set `lastTest` or `lastTestedAt`;
- set `entitlementStatus` to free or paid;
- create billing evidence, ProviderQuota records, quota bindings, or reservations;
- infer free plan eligibility from a model's presence in the list or price-shaped metadata;
- activate, rank, route, or select a default model.

Any model item with ambiguous account-specific/private/fine-tuned ownership must be skipped from the provider-global catalog until its scope is documented and the schema can represent it safely.

Absence from a search result or one filtered page is not evidence that a model is unavailable or deprecated.

## 7. Legacy Registry v2 and chat compatibility

This phase is catalog discovery only.

- Do not change the legacy Registry v2 chat/probe path.
- Do not silently substitute the selected ProviderConnection account context into legacy model chat requests.
- The current global `CLOUDFLARE_ACCOUNT_ID` behavior remains separately documented legacy behavior until a separately reviewed connection-to-model chat binding and Registry v2 migration exists.
- Do not change Durable Object namespace, class, migration tags, Registry v2 keys, model routing, or production traffic.
- Do not delete, rewrite, or infer entitlement from legacy model records.

A connection-specific discovery result does not authorize connection-specific Cloudflare inference routing.

## 8. Required acceptance tests

Before implementation PR approval, tests must demonstrate:

### Connection context and encryption
- A valid Cloudflare account ID is accepted and encrypted.
- Invalid lengths, non-hex characters, whitespace and control characters are rejected.
- Non-Cloudflare ProviderConnections reject account context.
- Existing non-Cloudflare records remain valid without a context field.
- Public summaries omit the raw and encrypted account ID and expose only a boolean configuration state.
- A saved Cloudflare connection without context cannot discover models.
- Credential replacement requires an explicit account ID and cannot retain a possibly mismatched old context.
- Concurrent stale update cannot overwrite a newer credential/context.
- Two Cloudflare ProviderConnections can safely store different account contexts.
- Plain account IDs, API tokens, ciphertext and HMAC values are absent from logs and owner responses.

### API and pagination
- Exact fixed HTTPS endpoint, GET method, Bearer header and account ID selection from the chosen connection.
- No caller-supplied URL, path, host, arbitrary query parameter or redirect target.
- Only documented parameters are used; `format=openrouter` is not used for canonical catalog writes.
- 401, 403, 404, 429, 5xx, timeout, network failure, redirect, non-JSON, malformed JSON and unsuccessful Cloudflare envelope are handled safely.
- Invalid or oversized pages do not begin persistence.
- Pagination is complete only under a verified termination contract.
- Byte, page, record and total-run limits return a partial result and do not infer deletion or deprecation.
- Duplicate model identities, malformed IDs and unknown item shapes fail closed.

### Catalog and safety boundary
- Global ProviderModelDefinition identity remains exact and idempotent.
- Unknown fields remain unknown.
- Ambiguous/account-private model records are not published globally.
- No ConnectionModelAccess is written by account-scoped catalog discovery.
- No free entitlement, billing evidence, quota, test evidence, activation, default selection or routing eligibility is inferred.
- Existing OpenAI, Groq, DeepSeek, Mistral, OpenRouter and Together tests remain unchanged and passing.

## 9. Rollout sequence

1. Accept this design and close the official model-item response-schema gap.
2. Implement the additive encrypted Cloudflare account context in a dedicated ProviderConnection code PR with no catalog adapter yet, if the schema evidence is still incomplete.
3. Add the Cloudflare catalog adapter in a separate reviewed PR only after the item shape and page-completion contract are verified.
4. Run root tests/build, AI Gateway tests, pinned Wrangler dry-run and security tests in GitHub Actions.
5. Provision any required secrets only after an explicit production release review. Do not deploy the Worker or Mini App as part of B6.4 code review.
6. Keep Registry v2 migration and chat routing changes behind a separate backup, staging restore, rollback and authorization gate.

Each implementation phase must have its own reviewed PR. A successful account-scoped catalog search does not authorize inference, quota, billing, production migration or deployment.

## 10. Decision status

This is a design proposal, not an implementation approval. It supplements the B6 contract and does not modify PR #25. The user-facing production Worker, its secrets, its Durable Object data and its Telegram Mini App remain unchanged by this document.

No live Cloudflare account request or credential was used to prepare this design.
