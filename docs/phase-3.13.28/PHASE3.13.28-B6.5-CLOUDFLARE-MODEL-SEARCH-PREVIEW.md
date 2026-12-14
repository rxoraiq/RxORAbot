# Phase 3.13.28 — B6.5 Cloudflare Model Search preview

Status: owner-only, read-only preview; no catalog persistence.

## Contract
- Uses `GET https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/models/search` with the selected Cloudflare ProviderConnection's encrypted account ID and token.
- Uses the standard response envelope (`success`, `errors`, `messages`, `result`); it never requests `format=openrouter`.
- Requests page 1 onward with `per_page=100` and increments page numbers until a valid empty `result` page.
- Safety bounds: 51 requests/pages, 5,000 observed records, 2 MiB response bytes, 25 seconds, and a 50-entry display sample. Any bound before the empty page is reported as `partial`, never complete.
- Requests are fixed HTTPS, `redirect: error`, `cache: no-store`; credentials are never logged or returned.

## Data handling
The observed shape is validated for `id`, `name`, `source`, `description`, `task`, `created_at`, `tags`, and `properties`. `properties[].value` is validated as bounded JSON but is not returned to the Mini App. The preview returns only property identifiers/counts and explicitly labels source IDs as semantically unverified. The standard Cloudflare `messages` array is treated as structured metadata, bounded to 100 entries, ignored by the preview, and never forwarded to the Mini App.

## Why this is not a catalog importer
The public API schema continues to describe `result` as generic objects, and the official SDK return type remains `unknown`. A sanitized eight-item sample showed UUID-shaped `id` and namespaced `name`, but did not define their identity semantics or establish `source` meaning, ownership, tenant visibility, or account-private/fine-tuned scope. No item is promoted to the provider-global catalog.

## Guarantees and non-effects
- Only the authenticated owner can call the route.
- Credentials and account ID are decrypted server-side and never returned.
- No registry write, canonical model ID assignment, ConnectionModelAccess, entitlement, billing, quota, test evidence, activation, default selection, or routing update occurs.
- No schema migration, secret change, Worker deployment, Mini App release, TgCloud push, webhook change, or scheduler activation is part of this phase.
