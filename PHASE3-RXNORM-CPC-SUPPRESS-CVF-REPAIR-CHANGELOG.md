# Phase 3 — RxNorm CPC SUPPRESS / CVF Repair

- Fixed the real-release parser bug that rejected all `RXNREL.RRF` rows because CPC rows legitimately have a blank `SUPPRESS` field and `CVF=4096`.
- Require the CPC content-view flag `4096` and accept only blank or `N` suppression values.
- Continue rejecting explicit suppressed values and rows outside the CPC content view.
- Added diagnostics for CPC-flagged rows, blank suppression in CPC rows, missing CPC flags and invalid suppression values.
- Updated fixtures to use the actual CPC row layout and added regression tests for blank `SUPPRESS` + `CVF=4096`, explicit suppression, and missing CVF.
- No database writes, schema changes, migrations, deployment, or Git operations.
