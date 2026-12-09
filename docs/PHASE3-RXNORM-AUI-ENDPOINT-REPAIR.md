# RxNorm CPC AUI Endpoint Repair

## Root cause established from the Termux diagnostic

The user's real `RXNREL.RRF` rows have 17 fields when counted by `awk -F'|'` because the RRF record includes a trailing delimiter. After removing the final empty field, the parser sees the expected 16 columns. The first endpoint columns `RXCUI1` and `RXCUI2` can be empty in valid atom-to-atom relationships where `STYPE1` and `STYPE2` are `AUI`; the RXAUI values are present instead. Example from the inspected file:

```text
|710074|AUI|SY||12365485|AUI||||RXNORM||||N||
```

The prior parser incorrectly classified those valid atom-level rows as malformed because it required both RXCUI columns to be populated. This explains the high `malformedRows` count and zero retained edges. The row is not malformed; its AUIs must be resolved through `RXNCONSO.RRF` column `RXAUI` (column 8, zero-based index 7) to column `RXCUI` (column 1, index 0).

## Repair

- Build an AUI -> RXCUI index from unsuppressed `RXNCONSO` rows from the approved RxNorm vocabularies.
- Resolve RXNREL endpoints directly when RXCUI is present.
- When RXCUI is empty and STYPE is `AUI`, resolve RXAUI through the index.
- Preserve both source AUIs, endpoint types, source-coded REL/RELA and NLM direction (`RXCUI2_TO_RXCUI1`).
- Distinguish structural malformed rows, suppressed rows, unresolved AUI endpoints, ambiguous AUI endpoints and rows with no selected CPC concept.
- Keep all edges as terminology identity metadata only; do not infer clinical facts, dose rules, interactions or Iraqi product registration.

## Safety

This patch changes only local RxNorm parsing and diagnostics. It does not import the batch, mutate the catalogue, alter the database schema, run migrations, or deploy.

## Rebuild

Rebuild to a new `v3` JSON path. Do not overwrite the original or `v2` batch. Review the diagnostics and sample edges before staging approval.
