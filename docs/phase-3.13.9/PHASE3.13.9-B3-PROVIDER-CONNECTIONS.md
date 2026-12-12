# Phase 3.13.9-B3 — Owner-only ProviderConnection management

Status: Merged into main through PR #20 on 2026-12-12 (merge commit 8203db651b0b1c029e17472d404366707d2e0092). No Worker deployment, secret change, Registry v2 migration, Durable Object migration, or production storage write was included.
Base: 6d12b919026a6668f57d5fab50cdb02e35be016f

## Scope

Expose a server-only, Telegram-owner-authorized workflow for creating, updating, listing, and deleting canonical ProviderConnection records in the existing AIRegistry Durable Object. This phase uses the B2 HMAC fingerprint helpers and the existing AES-256-GCM vault encryption. It does not expose connection records to ordinary Mini App users.

## Owner routes

- POST /owner/provider-connections/save accepts only provider, apiKey, and optional connection id.
- POST /owner/provider-connections/list returns bounded cursor-paginated summaries.
- POST /owner/provider-connections/delete deletes one exact connection ID.

All routes call authorizeOwner before processing. Provider URLs remain fixed in PROVIDERS; no arbitrary URL is accepted. Public summaries omit the encrypted credential envelope and the credential fingerprint. API keys are never returned or logged.

## Credential and identity handling

- A credential is encrypted with VAULT_ENCRYPTION_KEY before persistence.
- A dedicated PROVIDER_FINGERPRINT_KEYRING is required at request time and must remain independent of VAULT_ENCRYPTION_KEY.
- The Worker calculates active and retained-version credential fingerprint candidates.
- The same provider + exact credential is rejected as a duplicate even when its stored fingerprint uses a retained older key version.
- Before creating/updating a connection, the transaction fails closed if another same-provider connection uses a fingerprint key version missing from the submitted keyring; restore that key version or complete and verify re-indexing before removing it.
- Duplicate detection and record/index writes occur in one synchronous Durable Object transaction; the connection collection is bounded by the existing 5,000-record registry safety limit.
- Replacing a credential preserves the connection ID and creation time, but clears principal references because the new credential has not been re-verified.
- Connection updates use an expected updatedAt check inside the same transaction to reject stale concurrent writes instead of silently overwriting a newer credential.
- A connection's provider identity cannot be changed in place. Create a separate connection for another provider.
- Deleting a connection does not delete ProviderPrincipal records because principals may be shared by other connections.

## Fail-closed configuration

The new routes fail closed when PROVIDER_FINGERPRINT_KEYRING is not configured. This PR does not add the secret to Wrangler, provision it, or update any Cloudflare secret. The existing model registry and chat routes do not depend on this new secret and remain unchanged.

During HMAC key rotation, every older key version must remain in the keyring until all corresponding fingerprints and indexes are re-indexed and verified. Removing a key prematurely prevents matching fingerprints produced under that version; a dedicated re-index phase is required before retirement.

## Explicit non-goals

No provider live-verification API, principal discovery/linking, model catalog, connection-model access, billing/entitlement classification, ProviderQuota observation, QuotaReservation lifecycle, chat routing change, UI integration, or Registry v2 migration is included. No Worker deployment, Durable Object migration, secret update, or production storage mutation is authorized by this code PR.

## Validation

CI runs the root test suite, Vite production build, AI Gateway test suite, and pinned Wrangler dry-run on Ubuntu. Termux runs the root/Gateway tests and Vite build; Wrangler dry-run is left to GitHub Actions because local Android workerd compatibility is not assumed.
