# Phase 3 — RxNorm Relationship Parser Repair

- Fixed endpoint filtering so `RXNREL` edges are retained when either RxCUI endpoint belongs to the selected CPC concept set.
- Preserved NLM's documented relationship orientation (`RXCUI2_TO_RXCUI1`) and raw relationship identifiers / metadata.
- Added current CPC term types needed for identity graph links.
- Retained NLM-documented `RXN_AVAILABLE_STRENGTH` and `RXTERM_FORM` UI attributes separately from clinical facts.
- Added relationship / attribute diagnostics to batch output.
- Added an import-preview gate to prevent staging a non-empty RxNorm relation file when zero edges were retained.
- Added regression tests using NLM's documented RRF field layout and one-endpoint-in-subset scenarios.
- No database schema changes, migrations, data writes, network fetches, deployment, or Git operations.
