# RxORA Phase 3 - Medical Knowledge Integration Plan

## One knowledge layer, multiple consumers

The designated code branch is `tgcloud/lib/medical-knowledge/`. It is the shared boundary for:

1. AI assistant: retrieve only facts whose sources, jurisdiction, version and review state pass the gate; cite the source metadata in the context passed to the model.
2. Prescription reader: use names, identifiers, strengths, forms and routes to resolve OCR candidates. Uncertain handwriting or absent values remain unknown and are presented for user confirmation.
3. Dose calculator: use the exact confirmed product strength / concentration and validated units as input context. The deterministic calculation engine remains separate and never creates a dose recommendation.
4. Drug Safety Engine: run only against approved, reviewed facts for the exact patient/product scope. Missing data remains unavailable.
5. Prices / alternatives: return jurisdiction-aware price observations with explicit source/date/price-kind. Price never chooses a treatment.

## Integration boundaries

- `calculations.js` remains arithmetic-only.
- `trust-layer.js` remains fail-closed and should later consume the per-domain evaluation result from `knowledge/contracts.js`.
- `MedicalCalculationWorkspace.tsx` should only display structured results; it must not contain embedded dosing rules.
- AI service and OCR service should call server-side adapters in a later integration. Do not place API keys or licensed data in client-side bundles.
- The first version does not persist identifiable patient context.

## Recommended implementation order

1. Obtain authorised access / terms for Iraqi sources and obtain current Iraqi national treatment guidance.
2. Confirm reuse of Iraq EDL 2023 and WHO AWaRe 2025 classification.
3. Select an identity source (RxNorm Current Prescribable Content as a supplementary identifier, mapped to Iraqi products through GUDEA with permission).
4. Evaluate a commercial DDI/CDS provider (DrugBank, FDB or Medi-Span) for Iraq coverage and price.
5. Create a versioned import pipeline with source-specific adapters, validation, deduplication, provenance and quarantine.
6. Have a pharmacist reviewer approve every clinical rule before activation.
7. Only then propose a database schema/migration and backend API contract.
8. Wire the same read interface into AI, OCR, dose context and safety outputs.

## Minimum production gates

- No BNF / proprietary book / NC-SA content in a commercial catalogue without permission.
- No clinical fact without a source record and locator.
- No rule for IQ inferred solely from US/NZ data.
- No medicine price without kind, date, geography, pack basis and source.
- No `no interaction` or `safe` status without complete, validated scope.
- No patient-specific dosing output from the AI model.
- Rollback possible for every source batch and clinical-rule release.
