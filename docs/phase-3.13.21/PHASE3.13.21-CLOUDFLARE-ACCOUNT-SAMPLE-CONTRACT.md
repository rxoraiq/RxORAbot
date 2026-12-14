# Phase 3.13.21 — Cloudflare account Model Search sample contract review

Date: 2026-12-14

Status: Evidence review and documentation only. This phase does not implement a Cloudflare model adapter, call a customer account, provision or rotate credentials, change Worker secrets, migrate Registry data, or deploy code.

Base: current `main` after Phase 3.13.20.

## 1. Evidence captured

An owner-authorized, local, read-only request was made to the documented account-scoped endpoint:

`GET /accounts/{account_id}/ai/models/search?page=1&per_page=100`

The supplied sanitized sample records:
- `success: true`;
- `errors: []` and `messages: []`;
- a `result` array containing 8 representative entries copied from the first response page;
- no account ID, API token, request headers, ciphertext, or credential material.

The capture script intentionally retained at most the first eight result entries. Therefore, the sample does **not** establish the total number of models in the account or the full first-page result count. It also contains no evidence about later pages.

## 2. Observed result-item shape

Every one of the eight observed entries contains these top-level fields:

- `id`: UUID-shaped string;
- `source`: integer (the sample value is `1`);
- `name`: model identifier/name string, with examples using a namespaced `@cf/...` form;
- `description`: string;
- `task`: object containing `id`, `name`, and `description` (the nested description may be null);
- `created_at`: timestamp string;
- `tags`: array of strings;
- `properties`: array of objects containing `property_id` and `value`.

The sample demonstrates task diversity, including text generation, text embeddings, text classification, text-to-image, and voice activity detection.

## 3. Property values are heterogeneous

The `properties` array is not a flat typed record. Observed property IDs include:

- `async_queue`
- `price`
- `realtime`
- `require_workers_paid`
- `context_window`
- `function_calling`
- `reasoning`
- `reasoning_effort`
- `terms`
- `vision`
- `partner`
- `info`
- `lora`

Observed `value` shapes include:
- strings, including boolean-like strings such as `"true"` and numeric-looking strings such as context lengths;
- arrays of pricing objects, with unit, numeric price, and currency fields;
- nested objects, such as reasoning-effort metadata with supported efforts and default settings.

The adapter must preserve unknown property values as untrusted source metadata or ignore them. It must not coerce strings to booleans/numbers without a property-specific documented contract. In particular, property presence or a marketing description is not sufficient evidence for billing, free entitlement, quota, runtime support, or inference capability.

## 4. Identity and ownership remain unresolved

The sample exposes both `id` and `name`, but does not document their formal identity semantics. The UUID-shaped `id` and namespaced `name` must not be silently conflated. Before choosing the canonical `providerModelId`, confirm the stable identity contract with Cloudflare documentation or additional authoritative evidence.

Most importantly, none of the eight entries contains an explicit owner, visibility, tenant, account-specific, fine-tuned, or provider-global classification field. The integer `source` value is observed, but its meaning is not established by this sample. A single account sample cannot prove that all returned records are provider-global.

Therefore:
- do not classify `source: 1` as public/global;
- do not infer scope from `@cf/` names, descriptions, task labels, or property values;
- do not persist these records into the provider-global catalog yet;
- do not create or infer connection access, inference-test, free entitlement, billing, quota, activation, default-selection, or routing evidence from catalog presence.

A broader or different account sample alone would not prove the semantics of undocumented fields. An authoritative scope/identity contract is still required.

## 5. Safe implementation boundary

The sample is sufficient to establish that the exact account endpoint returned a richer item shape than the generic OpenAPI item declaration. It is not sufficient to authorize a production normalizer or persistence.

The next safe engineering work may:
1. add a read-only parser/validator for the observed envelope and field shapes, with no Registry writes;
2. preserve unknown property values without coercion;
3. validate the UUID-shaped `id`, `name`, nested task object, timestamp, tags and property-entry shape without assigning undocumented semantics;
4. add fixture tests using sanitized synthetic values rather than committing account response contents;
5. keep pagination bounded and treat completion as established only after a valid empty result page, per the previously reviewed SDK behavior.

Before provider-global persistence, obtain authoritative answers for:
- canonical stable model identity (`id` versus `name`);
- semantics and allowed values of `source`;
- whether the account endpoint can return account-private, fine-tuned, or tenant-specific records and how they are marked;
- property-specific types and semantics where RxORA intends to consume them.

## 6. Security and operational record

- The sample was captured by the owner in Termux using a read-only GET request.
- No credentials or account identifiers are included in this repository documentation.
- The raw account sample is not committed.
- No Cloudflare Worker secret, deployment, Durable Object, Registry record, or production setting was changed.
- No inference request was made.
- PR #25 and PR #33 remain separate open Draft design proposals and are not modified by this phase.

## 7. References

- Cloudflare account Model Search API: https://developers.cloudflare.com/api/ai/models/methods/list/
- Phase 3.13.19 pagination contract review: `docs/phase-3.13.19/PHASE3.13.19-B6.4-CLOUDFLARE-MODEL-SEARCH-CONTRACT-REVIEW.md`
- Phase 3.13.20 public catalog source boundary: `docs/phase-3.13.20/PHASE3.13.20-CLOUDFLARE-PUBLIC-CATALOG-SOURCE-BOUNDARY.md`
