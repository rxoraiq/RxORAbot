# Phase 3.13.9-B5B — Atomic Model Catalog and Access Storage Invariants

Status: Merged into main through PR #23 on 2026-12-12 (merge commit `a94d2d6f63cecd6e8b08cbdd0b5c046ddfc39121`). Pre-merge CI run `48955502803` and post-merge CI run `48955797397` both completed successfully.
Base: `4a658f10f4ed50a691553d721d83ce16bbfc6fad` (B5A merge).
Branch: `phase-3.13.9-b5b-atomic-model-catalog-access-20261212`.

## Purpose

Enforce the relationship rules that B5A intentionally deferred. The registry's canonical records remain separate: `ProviderConnection`, `ProviderModelDefinition`, and `ConnectionModelAccess`. Validation and relationship checks run in the Durable Object storage transaction that commits the record and its derived indexes.

## Provider-wide model identity

- The natural identity is the exact `(provider, providerModelId)` pair.
- A second model definition with the same pair is rejected even when it has a different registry `id`.
- The same `providerModelId` under a different provider is a distinct identity.
- Once a model definition is stored, its `provider` and `providerModelId` cannot be changed through record upsert. A different identity requires a different model definition record.
- Uniqueness is checked against validated canonical model records, not inferred from a potentially stale secondary index. The scan is bounded by the existing registry storage-record limit.

## ConnectionModelAccess referential integrity

Before a `ConnectionModelAccess` is written:

- its `ProviderConnection` must exist;
- its `ProviderModelDefinition` must exist;
- both records must validate as their declared record families;
- the connection provider and model provider must match.

The checks execute inside the same `transactionSync()` as index updates and the record write. Failed checks occur before any index or canonical-record mutation.

## Parent update and deletion safety

- A provider connection cannot change provider while it has any `ConnectionModelAccess` references.
- A provider connection cannot be deleted while referenced by a `ConnectionModelAccess`.
- A provider model definition cannot be deleted while referenced by a `ConnectionModelAccess`.
- Delete the access record first through the generic registry record operation, then delete an unreferenced parent if required.
- Existing provider-connection upsert also rejects a provider change.

No cascade deletion is performed. This avoids silently removing access records and makes relationship cleanup explicit.

## ConnectionModelAccess identity and typed quota references

- A `ConnectionModelAccess.id` is globally unique across access records and immutable after creation, even though its canonical storage key is the connection/model pair.
- The stable ID is retained because typed `QuotaBucketBinding.subjectId` and `ProviderQuota.scopeRef.id` values may refer to a connection/model access record.
- A typed `QuotaBucketBinding` with `subjectType: connectionModelAccess` must reference an existing access ID.
- A `ProviderQuota` with `scopeRef.type: connectionModelAccess` must reference an existing access ID, and its provider must match the provider of the linked connection and model.
- Deletion of a connection/model access record is rejected while either a typed quota-bucket binding or provider-quota scope references its ID.
- Remove those dependent references explicitly before deleting the access record. No quota calculations, observations, reservations, or routing decisions are added by these guards.

## Scope and non-goals

This phase hardens internal registry persistence. It adds no owner-facing CRUD routes, model discovery, provider API calls, catalog synchronization, routing changes, FREE_ONLY admission, quota observation or reservation, user-interface integration, secret changes, Registry v2 migration, Durable Object migration, production writes, or deployment.

B5A's distinction between public pricing evidence and account-specific entitlement remains unchanged. Passing these record and relationship checks does not make an access record eligible for routing. Future routing must independently enforce freshness, entitlement evidence, and all applicable quota constraints.

## Validation

The implementation tests cover duplicate natural model identity, provider-scoped identity, immutable model identity, missing connection/model references, provider mismatch, valid access storage and index creation, parent provider-change rejection while linked, blocked parent deletion, and successful deletion after removing the access record.

Required validation: root `npm test`, root Vite build, AI Gateway `npm test`, JavaScript syntax checks, `git diff --check`, and the Cloudflare Wrangler dry-run. No production deployment or migration is part of this phase.
