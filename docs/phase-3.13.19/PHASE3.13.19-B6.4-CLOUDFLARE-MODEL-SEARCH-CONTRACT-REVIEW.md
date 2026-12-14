# Phase 3.13.19 — B6.4 Cloudflare Model Search contract review

Date: 2026-12-14

Status: Evidence and documentation update only. This phase does not implement Cloudflare model normalization or discovery, call a customer Cloudflare account, change Worker secrets, migrate Registry data, or deploy code.

Base: `main` at `c52197a0f638d9d52890e9cd41d699e6823435f9`, after PR #34 (encrypted per-connection account context) and PR #35 (owner Mini App controls).

## 1. Why this review exists

PR #33 correctly identified two separate unknowns in the Cloudflare Workers AI Model Search flow:

1. how a bounded caller can determine when page-based enumeration is complete; and
2. which fields a result item contains, so RxORA can safely normalize it into the canonical `ProviderModelDefinition`.

The current public documentation and official TypeScript SDK provide useful evidence for the first question. They still do not provide a typed model-item contract for the second question. These two questions must not be treated as one blocker.

## 2. Official Model Search endpoint

Cloudflare documents:

- Method: `GET`
- Endpoint: `https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/models/search`
- `account_id`: required path parameter.
- `page`: optional integer, default `1`.
- `per_page`: optional integer, default `100`.
- Search filters: `task`, `author`, `source`, `hide_experimental`, `search`, and `include_deprecated`.
- `format=openrouter`: optional alternate marketplace response format; it changes the response shape and is not appropriate for RxORA's canonical provider catalog contract.

The documented default response envelope contains:

- `success`: boolean;
- `result`: array of objects;
- `errors`: array of objects;
- `messages`: array of strings.

The public OpenAPI schema types `result[]` only as a generic object. It does not declare required item properties such as stable provider model ID, display name, owner/scope, task, model type, context length, input/output modalities, lifecycle, or pricing metadata.

Official reference: https://developers.cloudflare.com/api/ai/models/methods/list/

## 3. Pagination contract clarified by the official TypeScript SDK

The Cloudflare documentation's JavaScript example states that the SDK automatically fetches more pages when `client.ai.models.list(...)` is consumed as an async iterator. The current public SDK source explains exactly how that works.

### 3.1 Model list resource

Source: https://github.com/cloudflare/cloudflare-typescript/blob/main/src/resources/ai/models/models.ts

The current source:

- implements `Models.list(params)` using `getAPIList(..., V4PagePaginationArray, ...)`;
- declares `ModelListResponse = unknown`;
- declares the model list response as `V4PagePaginationArray<ModelListResponse>`.

This independently confirms that the SDK does not currently expose a typed model-item schema.

### 3.2 Page iteration

Source: https://github.com/cloudflare/cloudflare-typescript/blob/main/src/core/pagination.ts

The relevant behavior is:

1. `V4PagePaginationArray.getPaginatedItems()` returns the response's `result` array.
2. `AbstractPage.hasNextPage()` returns false when the current page has no items.
3. When items are present, `V4PagePaginationArray.nextPageRequestOptions()` requests the next page by incrementing the current `page` value by one.
4. The async page iterator continues until a fetched page has an empty `result` array.

The paginator does not use `result_info.total_pages` to decide whether another page exists. RxORA must not invent or require that field.

### 3.3 Safe RxORA pagination policy

The public SDK implementation is sufficient to define a bounded enumeration strategy:

- start at `page=1`;
- use the documented default `per_page=100` unless Cloudflare publishes a stronger supported bound;
- validate every response as the normal Cloudflare envelope with `success === true` and an array-valued `result`;
- continue with `page + 1` while the page contains items;
- stop only after a valid empty `result` page;
- apply RxORA's own page, 5,000-record, 2 MiB response and execution-time limits;
- if a safety limit is reached before the empty page is observed, report `partial`, never `completed`;
- never infer model deletion or deprecation from a partial enumeration.

No `result_info`, `total_pages`, `has_more`, or cursor field is required or assumed by this algorithm.

## 4. Model-item schema remains unresolved

The pagination behavior does not solve model normalization.

The SDK's `ModelListResponse = unknown` and the OpenAPI `result.items` schema of generic objects mean RxORA still lacks a defensible public type contract for the model item. The documentation's response example also shows generic empty object items, not a representative Workers AI model.

Until one of the following is available, the adapter MUST NOT normalize or persist Cloudflare model items:

1. a more specific official Cloudflare model-item schema; or
2. an authorized, representative, sanitized response from the documented endpoint, validated against the current Workers AI catalog and reviewed for account/private model scope.

A sanitized response must not include API tokens, account IDs, ciphertext, request headers, or other credentials. Do not query or test a user's Cloudflare account without separate authorization and credentials supplied through the secure account workflow.

Unknown properties remain unknown. Do not derive capabilities, modalities, context length, display names, pricing, free entitlement, quota or lifecycle from model IDs or marketing descriptions.

## 5. Account context implementation already merged

- PR #34: https://github.com/rxoraiq/RxORAbot/pull/34
  - Adds optional `providerContext.kind = cloudflare_account` with AES-256-GCM encrypted account ID to Cloudflare ProviderConnection records only.
  - Requires a 32-character hexadecimal account ID for a new Cloudflare connection and whenever the credential changes.
  - Preserves the account context when a credential is unchanged and the owner omits the account ID.
  - Exposes only `accountContextConfigured` in the public owner summary.
  - Keeps the credential fingerprint HMAC keyring separate from the vault encryption key.
- PR #35: https://github.com/rxoraiq/RxORAbot/pull/35
  - Adds owner Mini App controls to save a Cloudflare token and account ID, or select an existing Cloudflare connection to update.
  - Does not display or return the account ID, token, or ciphertext.
  - Does not start model discovery.

Both PRs are merged into `main`. Their CI runs passed, including root tests/build, AI Gateway tests, and Wrangler deploy dry-run.

## 6. Boundaries that remain unchanged

- The legacy Registry v2 Cloudflare chat/probe path still uses its existing global `CLOUDFLARE_ACCOUNT_ID` setting. The new per-connection account context is not silently wired into that path.
- The Cloudflare Model Search endpoint is not yet called by RxORA.
- No Cloudflare `ProviderModelDefinition` records are created by this phase.
- No `ConnectionModelAccess`, successful inference test, free entitlement, billing evidence, quota, quota reservation, activation, default model selection, or routing eligibility is inferred from catalog presence.
- No production API calls, secret provisioning, Worker deployment, Mini App release, Durable Object writes, or Registry v2 migration were performed.

## 7. Next implementation gates

1. Obtain the official item schema or an authorized sanitized response and identify the actual stable model ID, display-name, ownership/scope and any other properties that are truly supplied.
2. Define and test a strict Cloudflare normalizer. Unknown or account-private/fine-tuned items must be skipped or rejected rather than promoted into the global catalog.
3. Implement Cloudflare Model Search pagination with the bounded empty-page termination contract above. Add tests for empty first page, multiple full pages, a final non-empty short page followed by an empty page, malformed envelopes, HTTP/auth failures, redirects, timeouts, response-byte limits, record/page limits, and partial completion.
4. Persist only complete, validated provider-global definitions using the existing atomic batch operation.
5. Keep connection access, inference tests, entitlement, billing, quotas and routing as separate follow-up work with separate authorization gates.

PR #33 remains the architecture proposal and is intentionally unchanged. This review narrows the pagination uncertainty but does not close the model-item schema blocker or authorize the adapter.
