# Phase 3.5.1 — Drug Safety Framework Foundation

## Purpose
This batch establishes the safety-domain contracts and an evidence-readiness envelope. It is not a functioning clinical screening database and does not issue medication-safety decisions.

## Domains
- Drug–drug interactions
- Allergy screening
- Contraindications and precautions
- Duplicate therapy
- Renal and hepatic adjustment evidence
- Pregnancy and lactation evidence
- Pediatric safety evidence
- Adverse effects and monitoring

## Result semantics
- `unavailable`: no eligible evidence or no confirmed medication identity.
- `needs-review`: evidence exists but clinical review or audit requirements are incomplete.
- `conflicting`: conflicting evidence is present.
- `expired`: evidence is expired.
- `evidence-ready-not-assessed`: a fact passed the existing source/evidence gate, but a clinical rule evaluator is not implemented. This is not a positive or negative clinical outcome.

Every result keeps `checked: false` and `clinicalResult: null`. Global clinical clearance is always false. The engine explicitly forbids statements that there is no interaction, no allergy, no contraindication or no duplicate therapy.

## Evidence gates
The engine delegates evidence eligibility to the current `evaluateEvidenceForClinicalUse` function. This preserves current source licensing, source registration, jurisdiction, population, effective-date and review requirements. Medication records only contribute when their IDs appear in `identityConfirmedMedicationIds`; candidate or guessed identity is not enough.

## Current coverage limitation
The production medication catalog remains empty. openFDA is label metadata and is not approved as an independent clinical decision source. RxNorm is an identity terminology source. Commercial clinical database candidates remain blocked until a commercial licence and Iraq coverage are confirmed. Therefore, the current result is intentionally unavailable for all actual clinical domains.

## Not implemented in this batch
- Interaction severity or mechanism evaluation.
- Ingredient-class matching for allergy or duplicate therapy.
- Contraindication and precaution matching.
- Creatinine-clearance/eGFR or liver-function calculations and dose adjustments.
- Pregnancy/lactation risk classification.
- Age/weight-specific pediatric rule evaluation.
- Adverse-effect and monitoring recommendation logic.
- Clinical alerts or patient-facing clearance.

These require licensed, jurisdiction-appropriate data, tested terminology mapping, explicit population scope and pharmacist/physician review.

## Release restrictions
No schema migration, bulk import, clinical knowledge activation or TgCloud deployment is part of Phase 3.5.1.
