# Phase 3.5.2 — Interaction Pair Review & Duplicate Ingredient Candidates

## Scope
This batch adds two conservative review utilities to the existing Drug Safety Foundation:

1. Pair-specific interaction evidence review.
2. Exact normalized active-ingredient overlap candidates for duplicate-therapy review.

Neither utility is a clinical interaction checker, prescribing recommendation, severity classifier, therapeutic-duplication diagnosis, or medication-stop instruction.

## Interaction review contract
`createDrugInteractionReview({ medicationRecords, identityConfirmedMedicationIds, interactionFacts, jurisdiction, populationScope, asOf })`

- Only records whose IDs are supplied in `identityConfirmedMedicationIds` are considered.
- The confirmation list must be created by trusted server-side identity resolution. It must never be accepted directly from an untrusted Mini App payload.
- The engine creates deterministic unordered pairs from confirmed records.
- An interaction fact is considered only when `domain === 'interaction'` and `medicationRecordIds` identifies exactly that pair. Evidence attached to another pair is ignored for the current pair.
- Every evidence item is passed through the existing provenance, source permission, jurisdiction, population, review and expiry gate.
- Missing pair evidence returns `unavailable`.
- Approved evidence that passes the evidence gate returns `evidence-ready-not-assessed`, not a clinical result.
- Conflicting, expired or pending-review evidence remains explicitly flagged.
- Every pair has `checked: false`, `clinicalResult: null`, and `mayDeclareNoInteraction: false`.

No interaction severity, mechanism, management, timing, contraindication, or negative interaction finding is inferred.

## Duplicate-therapy candidate contract
`createDuplicateTherapyReview({ medicationRecords, identityConfirmedMedicationIds })`

- Only identity-confirmed medication records are included.
- The comparison uses exact normalized strings in each record's `ingredients` array.
- Combination products are compared ingredient by ingredient.
- A match is `candidate-review-required`; it is not proof of duplicate therapy or an error. Intentional combinations, route, formulation, strength, dose, indication, and treatment context still require professional assessment.
- No exact match is reported only as `no-candidate-found-in-recorded-ingredients`; it is not a claim that duplicate therapy is absent.
- Missing ingredient mapping returns `unavailable`.
- Every output has `checked: false`, `clinicalConclusion: null`, `clinicalClearance: false`, and `mayDeclareNoDuplicateTherapy: false`.

## Source and jurisdiction restrictions
- openFDA SPL and RxNorm remain US identity/label context sources, not interaction evidence.
- Commercial sources such as DrugBank, FDB and Medi-Span remain blocked until a suitable contract, permission, regional coverage and local review are confirmed.
- No proprietary or uploaded reference text is copied into this batch.
- No Iraqi product identity, availability or registration is inferred from US terminology.

## Not included
- No interaction pair facts or rules are added.
- No therapeutic class equivalence or pharmacologic similarity model is added.
- No allergy, contraindication, renal, hepatic, pregnancy, lactation, pediatric or monitoring rules are activated.
- No patient data persistence, database migration, production knowledge import, UI activation or TgCloud deployment is included.

## Validation
Run `npm test`, `npm run build`, and `git diff --check` from the project root. Passing software tests validate the review contract only; they do not establish clinical validity or source coverage.

A dedicated `interaction-evidence.schema.json` defines pair-specific evidence metadata. It requires exactly two distinct medication record IDs and full source/review provenance; it intentionally contains no field for an interaction severity, management recommendation or negative conclusion.

## Coverage aggregation
- Interaction pair coverage exposes how many pairs lack pair-specific evidence. An assessment with fewer than two confirmed medication identities reports `insufficient-confirmed-medications`.
- Duplicate-ingredient candidate pairs remain visible even if another pair has incomplete ingredient mapping; the aggregate status reports the candidate and separately exposes partial coverage. Fewer than two confirmed identities is explicitly insufficient, not a completed screen.
