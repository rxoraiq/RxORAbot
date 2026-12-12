# Phase 3.13.9-B4 — Owner-verified ProviderPrincipal records and links

Status: Merged through PR #21 on 2026-12-12 (merge commit `94f2292cf626623a39de258f0bf84a3f1edaf860`). No deployment or production data mutation was included.
Base: `8203db651b0b1c029e17472d404366707d2e0092` (PR #20 merge).

## Purpose

Add an owner-only workflow for registering a stable provider account/organization/project identity and linking one or more ProviderConnections to it. This is an identity-management layer only. It does not create, infer, or update quota buckets.

## Owner routes

- `POST /owner/provider-principals/save` accepts `provider`, `scopeType`, `scopeIdentifier`, and `acknowledgeVerified: true`.
- `POST /owner/provider-principals/list` returns bounded cursor-paginated public-safe summaries.
- `POST /owner/provider-connections/link-principal` links one connection to one same-provider verified principal.
- `POST /owner/provider-connections/unlink-principal` removes that explicit link.

All routes pass through the existing Telegram owner authorization. Provider IDs must be in the fixed `PROVIDERS` allowlist. The owner must use a stable identifier copied/verified from the provider's own account, organization, or project settings. Do not use a display name, email, guessed identifier, API key, or provider name as a scope identifier.

## Privacy and identity handling

- The raw `scopeIdentifier` is accepted only in the owner request and fingerprinted in memory using the dedicated versioned HMAC keyring.
- The stored ProviderPrincipal contains only the opaque HMAC fingerprint, never the raw identifier.
- Public owner summaries omit the HMAC fingerprint and raw identifier.
- `identitySource` is fixed to `owner_verified`; the caller cannot select a different provenance or confidence value.
- `confidence: high` means the owner explicitly attested that the supplied stable scope identifier was checked against the provider account settings. It is not a provider API attestation and does not prove that the provider applies a shared quota to that scope.
- Creating a principal does not automatically link any connection. Linking requires the same provider and a high-confidence principal. Linking and unlinking are atomic and reject stale concurrent connection writes.
- Principal deduplication is provider + scope type + HMAC fingerprint. If any stored same-provider/scope-type principal uses a key version omitted from the submitted keyring, creation fails closed until that retained key version is restored or a separately reviewed re-index procedure is completed.

## Explicit non-goals

No provider API verification/discovery, ProviderModelDefinition catalog, ConnectionModelAccess discovery, billing or free-entitlement classification, ProviderQuota observation, quota binding/reservation, routing/failover change, Mini App UI integration, Registry v2 migration, production storage mutation, secret provisioning, Worker deployment, or traffic change.

A ProviderPrincipal link alone is not evidence that multiple keys share the same upstream quota. A future adapter must independently verify provider quota semantics before creating shared quota bindings or applying shared cooldowns.

## Safety boundary

- No Worker deployment, Durable Object migration, Registry v2 migration, production storage write, production traffic change, Cloudflare secret change, or HMAC key rotation is part of B4.
- `identitySource: owner_verified` and `confidence: high` record the owner's attestation only. The owner attestation is not a provider API attestation and does not prove provider-side quota sharing, billing entitlement, account plan, or service availability.
- Linking ProviderConnections to a ProviderPrincipal records an explicit identity relationship only. It does not create shared quota buckets, ProviderQuota observations, reservations, or cooldowns, and it must not change routing.
- Any future shared quota or account-entitlement logic requires separate provider-specific evidence and a separately reviewed implementation.

## Validation

The PR must test owner authentication, HMAC-only persistence, omission of identifiers/fingerprints from responses, retained-key-version fail-closed deduplication, pagination, same-provider linking, cross-provider rejection, unlinking, stale-write conflicts, and index integrity. Termux runs the root/Gateway tests and Vite build; GitHub Actions performs the pinned Wrangler dry-run on Ubuntu.
