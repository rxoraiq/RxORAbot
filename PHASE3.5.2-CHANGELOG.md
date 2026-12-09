# RxORA Phase 3.5.2 — Interaction Pair Review & Duplicate Ingredient Candidates

## Added
- Pair-specific interaction evidence review using exact confirmed medication-record ID pairs.
- Evidence gate reuse for source permission, provenance, jurisdiction, population, review and expiry.
- Explicit unavailable, needs-review, conflicting, expired and evidence-ready-not-assessed statuses.
- Exact normalized ingredient-overlap candidates for duplicate-therapy professional review.
- Combination-product ingredient-by-ingredient matching.
- Negative tests for wrong pair, unconfirmed identities, missing evidence, unsupported source, conflicts, expired evidence, missing ingredients, malformed identifiers and non-clear outcomes.

## Safety boundaries
- No drug interaction rules, severity ratings, clinical management or negative interaction conclusions are implemented.
- openFDA and RxNorm are not promoted to interaction decision sources.
- Commercial clinical databases remain unavailable until licence and Iraq coverage are confirmed.
- Ingredient overlap is a review candidate only; it is not a clinical duplicate-therapy finding.
- No candidate found in recorded ingredient strings is not a safety clearance.
- No patient persistence, migration, production import or TgCloud deployment is included.

## Files
- `tgcloud/lib/medical-knowledge/drug-interactions-duplicate-therapy.js`
- `tgcloud/lib/medical-knowledge/index.js`
- `tests/drug-interactions-duplicate-therapy.test.js`
- `docs/PHASE3.5.2-INTERACTIONS-DUPLICATE-THERAPY.md`
- `docs/PHASE3.5.2-APPLY-TERMUX.md`
- Added a dedicated JSON Schema for pair-specific interaction evidence references, requiring exactly two distinct medication IDs and evidence/reviewer provenance.

## Local preparation checks
- Isolated engine contract tests: 22/22 passed against a minimal adapter implementing the current knowledge-contract outcomes used by the tests.
- JavaScript syntax, interaction JSON Schema parsing, shell-script syntax, trailing-whitespace scan and ZIP integrity: passed.
- Full repository `npm test`: passed in the Phase 3.5.2 Termux worktree.
- Vite production build: passed in Termux; 1,585 modules transformed.

## Additional files
- `tgcloud/lib/medical-knowledge/interaction-evidence.schema.json`
- `scripts/validate-phase-3.5.2-termux.sh`
