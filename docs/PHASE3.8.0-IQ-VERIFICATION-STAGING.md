# Phase 3.8.0 — Iraq product verification staging packet (offline / review-only)

## Purpose

Build a portable, deterministic review packet from already-created Phase 3.7.0 GUDEA observations. This phase organizes evidence and duplicate candidate submissions for human review. It does not create canonical medicine records or publish an Iraqi catalogue.

## Inputs

The input JSON contains only a `batchId` and a `candidates` array of Phase 3.7.0 candidate objects. Each candidate is revalidated by calling the Phase 3.7.0 constructor again. The staging layer checks the source, source terms gate, lookup outcome, all review-only flags, and exact allowed fields at both the candidate and nested-object levels.

- Only `IQ-GUDEA` observations with `terms-review-required` source status are accepted.
- `found`, `not-found-in-lookup`, and `inconclusive` remain distinct outcomes.
- `not-found-in-lookup` is retained as a lookup event only; it is not an unregistered/unsafe conclusion.
- Evidence locators must still pass the official HTTPS GUDEA host check in Phase 3.7.0.
- Raw QR payloads are not accepted; only optional SHA-256 digests are retained.

## Duplicate and conflict semantics

- Repeated `candidateId` values with byte-equivalent normalized content collapse to one staged record and are listed in `identicalDuplicateCandidateIds`.
- Repeated `candidateId` values with different normalized content are all quarantined and listed in `conflictingCandidateIds`.
- Invalid records are reported with their input index and reason. Valid records in the same batch can still be included for review.
- No fuzzy matching, similarity scoring, registration-number uniqueness assumption, ingredient equivalence, or canonical product merging is performed.

## Output

The output is an offline review packet with summary counts, normalized candidate records, duplicate/conflict lists, and rejected-record reasons. It always sets:

- `approvedForCatalogImport: false`
- `catalogWritesPerformed: false`
- `publicDisplayAllowed: false`
- `clinicalActivationAllowed: false`
- `networkRequestsPerformed: false`

This output is not the production catalogue and must not be copied into `medications.catalog.json`.

## Build a packet in Termux

Create a local JSON file containing the Phase 3.7.0 candidate objects, then run:

```bash
node scripts/build-iq-product-verification-staging.js \
  "$HOME/storage/downloads/rxora-medical-sources/gudea-candidates.json" \
  "$HOME/storage/downloads/rxora-medical-sources/gudea-review-packet.json"
```

The output path must be outside the Git repository. The command refuses to overwrite an existing output file; choose a new output name for each run. It performs no HTTP requests and never writes to the catalogue or database.

## Validation

Run `bash scripts/validate-phase-3.8.0-termux.sh`. Tests cover valid records, not-found semantics, identical duplicates, conflicting IDs, tampered review flags, clinical-field rejection, wrong-source rejection, and batch bounds.

## Not included

- No live GUDEA integration, scraping, QR scanning, or official API assumptions.
- No persistence, database migration, TgCloud push, webhook update, or deployment.
- No price ingestion or public display permission.
- No Iraqi medicine catalogue import or clinical decision support activation.
- No claim that an observed result is a legal/regulatory determination.
