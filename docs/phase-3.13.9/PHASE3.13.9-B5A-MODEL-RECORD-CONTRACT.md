# Phase 3.13.9-B5A — Strict ProviderModelDefinition and ConnectionModelAccess record contracts

Status: Implementation candidate; dedicated review PR required.
Base: `94f2292cf626623a39de258f0bf84a3f1edaf860` (PR #21 merge).

## Purpose

Harden the existing versioned registry validators for the two model entities before adding discovery or owner-management routes. ProviderModelDefinition is provider-wide; the exact (provider, providerModelId) pair is its natural identity, with uniqueness enforcement reserved for the future catalog upsert workflow. ConnectionModelAccess is specific to one ProviderConnection + ProviderModelDefinition pair. These records must never be conflated.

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
- Cross-record existence and same-provider checks between a connection and model definition are deliberately deferred to the later atomic access-management phase; this schema-only change does not create access records or make them routable.

## Scope and non-goals

This phase adds no provider API calls, model discovery, owner CRUD routes, catalog synchronization, routing changes, FREE_ONLY admission, quota observation, quota binding/reservation, UI integration, secret changes, deployment, Durable Object migration, Registry v2 migration, or production writes. Existing Registry v2 remains untouched. The record contract and tests are preparation for a later separately reviewed discovery/access workflow.

## Validation

Termux runs the full root test suite, AI Gateway test suite, Vite build, JavaScript syntax checks, and `git diff --check`. GitHub Actions performs the pinned Wrangler dry-run. Tests cover strict schemas, identity boundaries, pricing evidence freshness, unknown access defaults, evidence-backed free classifications, paid-overage rejection for FREE_ONLY evidence, quota-scope references, and operation-specific testing semantics.
