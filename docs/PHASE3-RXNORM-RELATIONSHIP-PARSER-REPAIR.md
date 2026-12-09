# RxORA Phase 3 — RxNorm CPC Relationship Parser Repair

## Why this repair is required

The first Termux import preview reported 47,802 identity candidates, 0 retained relationship edges, and 2,600,682 skipped relationship rows. That batch is not suitable for staging because the relationships needed to connect ingredient, dose-form, clinical-drug, and branded concepts were absent.

NLM's RxNorm technical documentation defines the 16-column `RXNREL.RRF` row and states that `REL` / `RELA` describe the relationship of `RXCUI2` to `RXCUI1`. It also documents that a relationship can connect concepts or atoms and that CPC term types include additional forms such as `SCDC`, `SBDC`, `SCDF`, `SBDF`, and `DFG`.

The previous adapter attached a relationship only when `RXCUI1` was already present in the filtered concept map. That can discard a valid relationship when only `RXCUI2` is present in the selected CPC concepts. It also filtered out some current RxNorm term types.

## Repair behavior

- Expand the allowed RxNorm term types to the current CPC interface set documented by NLM.
- Retain a source-coded edge when either endpoint (`RXCUI1` or `RXCUI2`) is in the accepted concept set.
- Attach the edge to every endpoint present in the concept set while preserving the original row, RUI, atom identifiers, SAB, REL, RELA, directionality, and content-view flag.
- Represent the NLM relationship orientation explicitly as `RXCUI2_TO_RXCUI1`; do not infer clinical meaning from raw edges.
- Retain the NLM-documented identity/UI attributes `RXN_AVAILABLE_STRENGTH` and `RXTERM_FORM`, in addition to U.S.-only NDC and UNII identifiers.
- Emit reason counters for malformed, suppressed, disallowed-vocabulary, and no-known-endpoint relationship rows, plus SAB and RELA distributions.
- Block an RxNorm preview if the relationship file is non-empty but zero relationship edges were retained.

No dose, indication, interaction, contraindication, clinical rule, Iraqi registration, or Iraqi price is created by this repair.

## Rebuild the existing December 7, 2026 archive (no second download)

The first-run script retained the downloaded archive and extracted RRF files. After applying this patch in Termux, run:

```bash
cd ~/RxORA-Telegram-Serverless-V2 || exit 1

SOURCE_DIR=~/storage/downloads/rxora-medical-sources/rxnorm-cpc-2026-12-07/extracted/rrf-root
ARCHIVE=~/storage/downloads/rxora-medical-sources/rxnorm-cpc-2026-12-07/RxNorm_full_prescribe_12072026.zip
BATCH=~/storage/downloads/rxora-medical-sources/rxnorm-cpc-2026-12-07/staging/rxnorm-cpc-2026-12-07-v2.json

node scripts/medical-knowledge-build-rxnorm-batch.js \
  "$SOURCE_DIR" 2026-12-07 "$BATCH" "$ARCHIVE"

node scripts/medical-knowledge-import-preview.js "$BATCH"
```

The builder uses a new output name (`-v2.json`) and will not overwrite the original staging artifact. The preview remains non-writing: `approvedForCommit=false` and `writesPerformed=false`.

## How to interpret the next report

The builder prints:

- total relationship rows;
- retained relationship edges;
- skipped relationship rows;
- reason counts for each skipped category;
- relationship source vocabulary (SAB) counts;
- relationship-label (RELA) counts;
- U.S. identifier and UI identity-attribute counts.

If the new parser still retains zero edges, do not broaden the source-vocabulary allowlist blindly. Send the diagnostics so the remaining exclusion can be traced to the actual CPC file structure and source vocabulary terms.

## Validation

The repair is covered by tests for:

- official NLM RRF column positions and relationship orientation;
- retaining an edge when only `RXCUI2` is present in the selected concept set;
- identity UI attributes;
- suppression and unsupported-attribute handling;
- blocking an RxNorm batch with non-empty relationship input but zero retained edges.

The repair does not write to the catalogue, schema, or database.
