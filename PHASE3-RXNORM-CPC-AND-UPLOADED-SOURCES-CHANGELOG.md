# Phase 3 - RxNorm CPC download and uploaded-source review

- Added one-command Termux download of the NLM Current Prescribable Content (CPC) release dated 2026-12-07.
- Added NLM MD5 verification before extraction.
- Updated the RxNorm adapter to parse RXNCONSO, RXNREL and RXNSAT.
- Preserves source-coded relationship edges and U.S. NDC / UNII identifiers as U.S.-only identity metadata.
- Preserves NLM acknowledgement text in source registry metadata.
- Keeps all RxNorm rows US-only and candidate-only; no Iraqi product registration or clinical claims are inferred.
- Keeps importer preview-only; no catalogue, schema or database writes.
- Added detailed review of all four uploaded PDFs and their actual edition / jurisdiction / reuse limits.
- No database migration, deployment, Git commit or Git push was performed.
