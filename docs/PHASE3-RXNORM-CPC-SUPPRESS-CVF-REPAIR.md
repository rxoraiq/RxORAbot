# RxORA Phase 3 — RxNorm CPC SUPPRESS / CVF Repair

## Root cause

The user's actual `RXNREL.RRF` rows have the standard 16-column layout after removing the final RRF delimiter:

- Column 15 (zero-based index 14): `SUPPRESS` — blank in the supplied CPC rows.
- Column 16 (zero-based index 15): `CVF` — `4096` in the supplied CPC rows.

The parser incorrectly required `SUPPRESS === 'N'` for every relationship row. That classified all CPC relationship rows as suppressed even though the CPC subset is documented by NLM as containing no obsolete or suppressed data and its rows are marked with `CVF=4096`.

NLM documents the CPC subset as containing active RxNorm normalized names, codes, attributes and relationships; it excludes obsolete or suppressed content and states that CPC members are flagged `4096` in CVF. The RXNREL schema has 16 columns, with `SUPPRESS` followed by `CVF`.

References:
- https://www.nlm.nih.gov/research/umls/rxnorm/docs/prescribe.html
- https://www.nlm.nih.gov/research/umls/rxnorm/RxNorm_entity_diagram.pdf

## Corrected acceptance rule

For this CPC-only parser:

1. Require `CVF === '4096'`.
2. Accept `SUPPRESS === ''` or `SUPPRESS === 'N'`.
3. Reject non-empty suppression values other than `N`.
4. Do not interpret `CVF=4096` as a suppression value.
5. Keep `RXNREL` endpoint and relationship semantics source-coded; this repair does not infer clinical facts.

This rule is intentionally limited to the NLM CPC subset. It must not be copied blindly to the full RxNorm/UMLS release or other vocabularies.

## Diagnostics added

- `cpcFlaggedRows`
- `blankSuppressCpcRows`
- `missingCpcFlagRows`
- `invalidSuppressValueRows`

## Safety

This repairs identity relationship extraction only. It does not create doses, interactions, contraindications, Iraqi registration, local prices, or clinical recommendations. The import preview remains non-writing and requires separate review/approval.
