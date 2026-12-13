# Phase 3.13.10-B6.2 — Provider Directory and OpenRouter Public Catalog

Status: Draft implementation stacked on B6.1 PR #26. This phase must not be merged independently of its base branch.

## Purpose

Create a broad, owner-visible provider directory and implement a bounded, owner-triggered import of OpenRouter's public model catalog. Keep public catalog metadata, account-specific model access, billing entitlement, and live inference testing separate.

## Directory sources

- Models.dev is registered as an MIT-licensed public model/provider metadata source. Its API reference is `https://models.dev/api.json?type=all`. This phase records the source but does not ingest its entire multi-provider dataset at runtime; a later bounded synchronizer must validate its schema, payload size, source version and field provenance before persistence.
- Awesome Free AI Providers is registered as CC0-1.0 and its November 2026 snapshot is used for a broad candidate directory. Its offer descriptions are community research pointers and are explicitly not provider billing evidence.
- LiteLLM's provider documentation is a protocol research reference only. Its repository currently reports `NOASSERTION` for its license; no LiteLLM code or price data is copied into RxORA.

The directory contains 50+ providers/AI service candidates. Each record separates provider identity, compatibility hints, reported offer, and RxORA integration state. `directory_only` entries are not accepted as connection providers, cannot receive API keys, and cannot be selected for chat or routing.

## OpenRouter public catalog

- Fixed endpoint: `GET https://openrouter.ai/api/v1/models?output_modalities=all&limit=200&offset=0`.
- The official API requires a Bearer key. The owner selects a previously encrypted OpenRouter ProviderConnection; the Worker decrypts the key in memory and sends it only to the fixed OpenRouter HTTPS models endpoint. The key is never returned, logged, or accepted from the catalog sync payload.
- The documented `output_modalities=all` and `limit`/`offset` protocol is used to retrieve text, image, audio, video, embeddings and other output classes. Each page is capped at 200 records.
- HTTPS, redirect rejection, no-store, 20-second per-page timeout, 30-second invocation budget, 2 MiB per-page response limit, 5,000 model limit, stable `total_count`, safe next-link validation and duplicate-ID rejection are enforced.
- Persist only normalized `ProviderModelDefinition` batches, at most 200 records each, using the existing atomic registry batch path. Extend the accepted modality vocabulary additively for file, embedding, speech, transcription, rerank and decision model classes; canonicalize the documented `embeddings` alias to `embedding`.
- No `ConnectionModelAccess` records are created by public catalog sync.
- Public price values, including zero, are retained only as expiring `public_catalog` observations. They never imply account entitlement, FREE_ONLY, available quota, test success, or routing eligibility.
- Sync is idempotent from the start; partial writes are reported as partial and safe to retry. No destructive removal or deactivation is inferred from absence.

## Owner Mini App

The AI owner panel exposes a searchable provider directory, source/licence information, integration state, a password-style field for saving an OpenRouter ProviderConnection, a selector for existing saved OpenRouter connections, and an explicit catalog sync action. The credential is encrypted inside the Worker and never reused against another host. The directory is informational: only existing supported provider IDs are available in the legacy model form. No arbitrary URL, provider endpoint, or third-party API key is accepted by the directory.

## Explicit non-goals

- No new live provider connection adapters beyond the existing B6.1 cohort.
- No automatic free classification, trial/credit inference, entitlement, quota observation or FREE_ONLY admission.
- No provider API key discovery by guessing or trying a credential against several hosts. OpenRouter catalog sync uses only the explicitly selected OpenRouter connection.
- No new chat routing, ranking, model activation, fallback or Registry v2 changes.
- No Durable Object namespace migration, production storage migration, secret change or deployment.
- No production inference tests; the OpenRouter catalog request is authenticated for model listing only and does not send chat-completion or generation requests.

## Validation

Gateway tests, root Node tests, Vite production build, syntax checks and `git diff --check` run locally in Termux. GitHub Actions performs the pinned Wrangler bundle validation without deployment. PR #25 remains separate; PR #26 remains the B6.1 base; this phase is opened as a Draft stacked PR targeting the B6.1 branch.
