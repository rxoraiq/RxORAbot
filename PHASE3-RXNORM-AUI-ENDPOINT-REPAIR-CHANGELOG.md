# Phase 3 — RxNorm AUI Endpoint Repair

- Fixed RXNREL parsing for valid atom-to-atom relationships with blank RXCUI columns and STYPE=AUI.
- Added RXNCONSO RXAUI-to-RXCUI resolution, including ambiguity tracking.
- Corrected RXNREL directionality and relationship-group column mapping.
- Split malformed-row diagnostics from unresolved and ambiguous endpoint diagnostics.
- Added regression tests using the exact row shape observed in the real CPC release.
- No catalogue/database writes, schema changes, migrations, commits or deployments.
