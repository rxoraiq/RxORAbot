# Phase 3.10 changelog

- Add complete page-level coverage indexing for the four uploaded PDFs (43 + 928 + 160 + 1,906 expected pages).
- Add source-specific topic and medication-field discovery signals for antibiotic guidance, WHO AWaRe infographics, injectable references and BNF monograph domains.
- Record per-file and per-page SHA-256 digests, page counts, word counts and rights boundaries.
- Keep raw source text out of the manifest and repository; no proprietary tables, monographs, dose instructions or infographics are copied.
- Keep all indexed material review-only, non-clinical and blocked from catalogue import.
- Add tests and Termux validation; no database, catalogue, webhook, TgCloud or deployment changes.

## Phase 3.10.1 alignment correction

- Align uploaded-source coverage with all five source records in the central `phase-3.10.1` release.
- Add BNF for Children 2022–2023 (1,315 pages) and paediatric topic/field discovery signals.
- Use canonical WHO and BNF 85 source IDs in generated manifests while retaining legacy identifiers for existing consumers.
- Pin all five source-file SHA-256 values to the central manifest and fail closed on hash or page-count mismatch.
- Correct expected full-page coverage from 3,037 to 4,352 pages.
- Preserve the BNF filename/internal-edition conflict as a provenance quarantine; no clinical activation or catalogue import is enabled.
