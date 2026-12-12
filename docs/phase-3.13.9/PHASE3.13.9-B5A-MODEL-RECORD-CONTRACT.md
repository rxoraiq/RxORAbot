# Phase 3.13.9-B5A — Strict ProviderModelDefinition and ConnectionModelAccess record contracts

Status: Merged into main through PR #22 on 2026-12-12 (merge commit `4a658f10f4ed50a691553d721d83ce16bbfc6fad`).
Base: `94f2292cf626623a39de258f0bf84a3f1edaf860` (PR #21 merge).

## Purpose

Harden the existing versioned registry validators for the two model entities before adding discovery or owner-management routes. The B5A scope established strict record shapes; provider-wide uniqueness and cross-record referential integrity were intentionally left to a later atomic persistence phase. ProviderModelDefinition is provider-wide; the exact (provider, providerModelId) pair is its natural identity, and B5B subsequently enforced uniqueness during model-record writes. ConnectionModelAccess is specific to one ProviderConnection + ProviderModelDefinition pair. These records must never be conflated.

## ProviderModelDefinition

The strict v1 shape contains provider/model identity, display name, discovery source and catalog version, context length, input/output modalities, provider-declared capabilities, opaque capability-evidence references, sourced public-pricing observations, lifecycle status, and first/last discovery timestamps.

- No connection ID, API key, account plan, per-connection entitlement, availability, or quota values are allowed in the global model definition.
- Public pricing evidence is source-linked and expires. A zero price is retained as a public price observation only; it is not an entitlement decision and cannot establish FREE_ONLY eligibility.
- Declared capabilities are provider claims. `ArabicQuality` is intentionally excluded from provider-declared capabilities and must come from separate RxORA evaluation evidence.
- Modalities and capabilities are explicit bounded lists; duplicates and unknown values fail validation.

## ConnectionModelAccess

The strict v1 shape contains the connection/model pair, availability, access source, entitlement classification, optional billing evidence, last discovery time, one operation-specific last-test record, last-tested time, and access expiry.

- Unknown is the default and is permitted without discovery or billing evidence.
- Available/unavailable requires a source and discovery timestamp tied to that connection/model pair.
- A non-unknown entitlement requires billing evidence with provenance, confidence, expiry, model-inclusion status, overage behavior, and opaque quota-bucket references. No quota numbers are copied into this record.
- `free_verified` and `free_quota_limited` require high-confidence evidence that the model is included without charge and overage is hard-blocked. `free_quota_limited` also requires at least one quota-bucket reference. This validation does not itself make the record eligible for routing; the future router must check freshness and all applicable quota buckets.
- A last test records one exact operation. A successful text-chat test does not certify vision, PDF, audio, function calling, structured output, or Arabic quality.
- In B5A, cross-record existence and same-provider checks between a connection and model definition were deliberately deferred to the later atomic access-management phase. B5B subsequently implemented those storage invariants. The B5A schema-contract phase alone did not establish cross-record integrity or make access records routable.

## Scope and non-goals

This phase adds no provider API calls, model discovery, owner CRUD routes, catalog synchronization, routing changes, FREE_ONLY admission, quota observation, quota binding/reservation, UI integration, secret changes, deployment, Durable Object migration, Registry v2 migration, or production writes. Existing Registry v2 remains untouched. The record contract and tests provided the schema foundation for B5B's separate atomic persistence phase. Provider API discovery, automatic catalog synchronization, and owner-facing discovery/CRUD workflows remain separate subsequent work.

## Follow-on implementation — B5B

The schema-only B5A change was merged through PR #22 on 2026-12-12. Its deferred
persistence guarantees were subsequently implemented in B5B, merged through
PR #23 on 2026-12-12 (merge commit
`a94d2d6f63cecd6e8b08cbdd0b5c046ddfc39121`).

B5B added the following storage invariants:

- Provider-wide uniqueness for the exact `(provider, providerModelId)` identity.
- Atomic existence and same-provider checks for ConnectionModelAccess references.
- Protection against changing or deleting parent records while referenced.
- Stable, unique ConnectionModelAccess IDs and integrity checks for typed
  ProviderQuota and QuotaBucketBinding references.

B5B remains a persistence-hardening phase. It does not add provider discovery,
owner-facing catalog CRUD, FREE_ONLY routing admission, quota observation or
reservation, Registry v2 migration, Durable Object migration, or deployment.

See [B5B — Atomic Model Catalog and Access Storage Invariants]
(PHASE3.13.9-B5B-ATOMIC-MODEL-CATALOG-ACCESS.md).

## Validation

Termux runs the full root test suite, AI Gateway test suite, Vite build, JavaScript syntax checks, and `git diff --check`. GitHub Actions performs the pinned Wrangler dry-run. Tests cover strict schemas, identity boundaries, pricing evidence freshness, unknown access defaults, evidence-backed free classifications, paid-overage rejection for FREE_ONLY evidence, quota-scope references, and operation-specific testing semantics.
