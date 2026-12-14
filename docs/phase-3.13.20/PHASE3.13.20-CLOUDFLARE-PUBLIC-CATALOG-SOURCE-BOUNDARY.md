# Phase 3.13.20 — Cloudflare public catalog source boundary

Date: 2026-12-14

Status: Documentation-only evidence clarification. This phase does not implement a Cloudflare model adapter, call a customer Cloudflare account, change Worker secrets, migrate Registry data, or deploy code.

Base: `main` at `c6f836d0fa75191d46f6f929c3b7fe6d65a77971`.

## 1. Finding

Cloudflare's public Workers AI documentation site contains a model collection whose records have useful metadata such as model name, task, description, tags, properties, and model input/output schema. That collection is **not demonstrated to be the response contract** of the account-scoped Model Search API used by RxORA.

The Cloudflare documentation repository's model-sync script identifies a separate source:

`https://ai-cloudflare-com.pages.dev/api/models`

The script reads `data.models` from that source and writes each record into the documentation site's `src/content/workers-ai-models` collection. This is a different URL and a different integration path from the account-scoped API:

`GET https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/models/search`

The two data sources must not be treated as interchangeable without an explicit Cloudflare contract that establishes equivalence.

## 2. What the public documentation collection declares

The Cloudflare documentation repository's `src/content.config.ts` defines its `workers-ai-models` collection with fields used by the documentation site:

- `id`
- `name`
- `description`
- optional numeric `source`
- `task` object, including a task name
- `tags`
- `properties` array with `property_id` and `value`
- optional `schema`, retained as untyped data

The documentation resolver consumes these records as a documentation data source. It reads `name` as a model name, `task.name` as the task label, and the `properties` array as catalog properties.

This establishes the structure of the **documentation site's own data collection**. It does not establish that the account-scoped Model Search endpoint returns the same object shape, nor that all those fields are present for every account or model.

## 3. Direct account API evidence remains unchanged

The official Model Search OpenAPI operation documents the normal envelope with `success`, `result`, `errors`, and `messages`, and types `result` as an array of generic objects. The official Cloudflare TypeScript SDK currently declares `ModelListResponse = unknown`.

Consequently, there is still no documented item-level contract for the fields RxORA needs to normalize a Cloudflare result safely. In particular, the public docs collection cannot be used to assume that the account endpoint supplies:

- a stable provider model identifier in any particular field;
- display name or provider ownership/scope metadata;
- model task/type or model capabilities;
- context length or modalities;
- lifecycle/deprecation signals; or
- pricing/billing evidence.

Do not infer any of these from IDs, documentation records, marketing descriptions, or a separate catalog source.

## 4. Implementation decision

The Cloudflare B6.4 discovery adapter remains blocked from normalization and persistence until one of these is available:

1. an official item-level schema for the exact account-scoped Model Search endpoint; or
2. an authorized, representative, sanitized response captured from that exact endpoint and reviewed against account/private-model scope.

The sample must preserve the response envelope and representative model item fields, while excluding API tokens, account IDs, request/response headers, ciphertext, and other credentials. It must not be replaced by a model JSON file from the public documentation repository.

When the contract is established, implementation must continue to follow the already documented bounds:

- fixed HTTPS endpoint and same-connection credentials/account context;
- explicit page increments beginning at page 1;
- continue until a valid empty `result` page;
- bounded pages, records, response bytes, and elapsed time;
- report partial enumeration when a safety bound is reached before the terminating empty page;
- normalize only fields supported by the exact account API contract; and
- persist only complete, validated provider-global definitions using the existing atomic batch path.

No partial enumeration may imply deletion or deprecation. Discovery alone must not create connection access, inference-test, free-entitlement, billing, quota, activation, default-selection, or routing evidence.

## 5. References

1. Cloudflare Model Search API: https://developers.cloudflare.com/api/ai/models/methods/list/
2. Cloudflare TypeScript SDK Model Search resource: https://github.com/cloudflare/cloudflare-typescript/blob/main/src/resources/ai/models/models.ts
3. Cloudflare documentation model sync script: https://github.com/cloudflare/cloudflare-docs/blob/6f42a909b2589270219f522a7a7ee74b746b719d/bin/fetch-ai-models.js
4. Cloudflare documentation collection schema: https://github.com/cloudflare/cloudflare-docs/blob/6f42a909b2589270219f522a7a7ee74b746b719d/src/content.config.ts
5. Cloudflare documentation model resolver: https://github.com/cloudflare/cloudflare-docs/blob/6f42a909b2589270219f522a7a7ee74b746b719d/src/util/models/model-resolver.ts

## 6. Safety and validation

- Documentation-only change; no Worker source, Mini App, Registry, or configuration is changed.
- No Cloudflare customer-account API request was made.
- No credentials or account identifiers were accessed or committed.
- No secrets were provisioned and no production deployment occurred.
- PR #25 and PR #33 remain separate, open Draft design proposals and are not modified by this phase.
- Repository CI is the validation gate for root tests/build, Gateway tests, and Wrangler deploy dry-run.
