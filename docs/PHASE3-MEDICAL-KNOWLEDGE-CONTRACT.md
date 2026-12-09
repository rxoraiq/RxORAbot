# RxORA Medical Knowledge Data Contract

Version: 1.0.0 (proposal, code scaffold only)
Jurisdiction default: IQ
Status: not connected to production database or UI

## Purpose

One shared, provenance-preserving knowledge contract will serve future adapters for:

- AI assistant explanations;
- prescription OCR/extraction and medication matching;
- dose-calculation context and unit/product validation;
- drug safety screening;
- Iraqi product verification and pricing.

The contract is not itself a drug database and contains no clinical rules. The initial local catalogue is intentionally empty.

## Medication identity model

Separate the entities below. Never conflate a molecule with a brand or a specific pack/product.

- Medication: normalized active ingredient / salt / combination identity.
- Name: generic, brand, synonym, Arabic spelling, English spelling, transliteration (with language tag and provenance).
- Product: exact branded/manufacturer product, jurisdictional registration, dosage form, strength, concentration, route, package size and identifiers.
- Clinical fact: one fact in one domain and one explicit population/route/jurisdiction scope.
- Evidence: source, version, locator, retrieval date, effective dates, permission and human review status.
- Price observation: amount, currency, pack basis, price-kind, geography, date and source.

## Required clinical fact envelope

```json
{
  "id": "FACT-ID",
  "medicationId": "MED-ID",
  "domain": "contraindication",
  "jurisdiction": "IQ",
  "populationScope": "adult",
  "routeScope": ["oral"],
  "conditions": {},
  "value": {},
  "status": "pending-review",
  "effectiveFrom": "YYYY-MM-DD",
  "effectiveTo": null,
  "evidence": {
    "sourceId": "SOURCE-ID",
    "sourceVersion": "edition-or-dataset-version",
    "locator": "page / section / SPL set ID / record ID",
    "retrievedAt": "YYYY-MM-DD"
  },
  "review": {
    "status": "pending",
    "reviewedAt": null,
    "reviewerRole": null
  }
}
```

This is a schema example, not a medication fact.

## Status meanings

- `verified`: the exact fact has a permitted source, correct jurisdiction/population scope, active evidence, and documented independent review.
- `pending-review`: extracted/ingested but not yet reviewed.
- `needs-review`: information incomplete or review missing.
- `conflicting`: evidence conflicts; no clinical answer may be issued.
- `expired`: fact/source no longer valid for current use.
- `unavailable`: no suitable evidence or coverage.
- `not-applicable`: source-backed rule says the domain does not apply to the selected context.

`verified` never means “the medication is safe overall”; it applies only to the named fact/domain and scope.

## Price contract

`priceKind` must be one of `official-patient-price`, `procurement-award`, `tender-offer`, `pharmacy-observed`, or `other`. Required fields: amount, currency, packBasis, jurisdiction, observedAt, evidence. Never compare two price rows as like-for-like unless pack basis, currency and priceKind are compatible.

## Shared adapter envelope

AI, OCR and calculation modules should call the same read-only interface and receive:

- normalized medication candidates (not final identity unless product confirmation is complete);
- structured facts and evidence provenance;
- per-domain statuses and source coverage;
- explicit missing information;
- limitations and jurisdiction/population scope;
- a safety policy that forbids dose generation, inferring missing patient data, or asserting no interaction without coverage.

OCR output remains a candidate extraction until confirmed. OCR must never silently fill missing strength, route, frequency, duration, or patient weight.

## Trust rules

A clinical fact can only pass the clinical-use gate if:

1. source ID is registered and source is approved for the intended commercial use;
2. source version and record locator are present;
3. the jurisdiction matches the current use;
4. population scope and route match the patient/product context;
5. effective dates are current;
6. no unresolved source conflict exists;
7. qualified clinical reviewer approval is recorded.

Missing one of these conditions returns an unavailable/needs-review/expired/conflicting status, never a reassuring negative.

## Storage decision

This version uses checked-in JSON/module contracts only. It does not add SQL tables, change `tgcloud/schema.js`, create migrations, store patient data, or connect an API. A future backend persistence design requires a separate schema proposal, access-control review and explicit approval.
