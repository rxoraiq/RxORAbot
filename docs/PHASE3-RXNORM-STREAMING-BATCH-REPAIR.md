# RxORA Phase 3 — RxNorm Streaming Batch Repair

## Why this repair is necessary

The previous builder loaded all three RRF files into memory, split the full 191 MB relationship file into millions of JavaScript strings, then built an in-memory object graph. On Termux this exceeded the Node heap limit. The earlier repair ZIP also accidentally contained a nested duplicate project folder, causing Node's test discovery to execute a duplicate test file from the wrong relative path.

## What changes

- Adds a streaming CPC builder using `readline` over `RXNCONSO.RRF`, `RXNREL.RRF`, and `RXNSAT.RRF`.
- Keeps the small identity concept map and AUI index in memory, but streams all relationship edges to `relationship-edges.ndjson` instead of attaching millions of edge objects to every concept.
- Writes identity candidates to `identity-records.ndjson` and metadata / hashes / counts to `manifest.json`.
- Writes into a temporary directory and atomically renames it when complete; an existing output directory is never overwritten.
- Adds a streaming preview that verifies SHA-256 hashes, lengths, record counts, edge counts, source permissions, US-only scope, duplicates, and basic record shape without loading the complete batch into memory.
- Preview remains read-only: `approvedForCommit=false`, `writesPerformed=false`.
- No database schema, database rows, clinical dose rules, Iraqi registration, or prices are created.

## Termux recovery from the previous patch archive

The prior ZIP mistakenly created a nested directory named `RxORA-Phase3-RxNorm-CPC-Suppress-CVF-Repair-Patch/` containing a duplicate test. Move that generated folder out of the repository before running tests:

```bash
BACKUP=~/storage/downloads/RxORA-STREAMING-REPAIR-BACKUP-$(date +%Y%m%d-%H%M%S)
mkdir -p "$BACKUP"
if [ -d ./RxORA-Phase3-RxNorm-CPC-Suppress-CVF-Repair-Patch ]; then
  mv ./RxORA-Phase3-RxNorm-CPC-Suppress-CVF-Repair-Patch "$BACKUP/previous-nested-patch-copy"
fi
```

This preserves the duplicate folder in the backup rather than deleting it.

## Apply and verify

```bash
cd ~/RxORA-Telegram-Serverless-V2 || exit 1
unzip -t ~/storage/downloads/RxORA-Phase3-RxNorm-Streaming-Batch-Repair-Patch.zip || exit 1
unzip -o ~/storage/downloads/RxORA-Phase3-RxNorm-Streaming-Batch-Repair-Patch.zip -d .
npm test
node --check tgcloud/lib/medical-knowledge/rxnorm-cpc-stream.js
node --check tgcloud/lib/medical-knowledge/streaming-import-preview.js
node --check scripts/medical-knowledge-build-rxnorm-batch-stream.js
node --check scripts/medical-knowledge-import-preview-stream.js
npm run build
```

## Rebuild from the already downloaded NLM archive

Do not download RxNorm again. The existing release archive and extracted RRF files are reused. Write to a new directory so prior `v1`–`v4` artifacts remain untouched:

```bash
SOURCE_DIR=~/storage/downloads/rxora-medical-sources/rxnorm-cpc-2026-12-07/extracted/rrf-root
ARCHIVE=~/storage/downloads/rxora-medical-sources/rxnorm-cpc-2026-12-07/RxNorm_full_prescribe_12072026.zip
BATCH_DIR=~/storage/downloads/rxora-medical-sources/rxnorm-cpc-2026-12-07/staging/rxnorm-cpc-2026-12-07-v4-stream

node scripts/medical-knowledge-build-rxnorm-batch-stream.js \
  "$SOURCE_DIR" 2026-12-07 "$BATCH_DIR" "$ARCHIVE"

node scripts/medical-knowledge-import-preview-stream.js "$BATCH_DIR"
```

The preview should report non-zero relationship edges, zero malformed relationship edges, intact file hashes, and `ready-for-review`. If any integrity or parser gate fails, stop and retain the output directory for diagnosis.

## Data layout

- `manifest.json`: release, source hash, parser counts and file checksums.
- `identity-records.ndjson`: one US-only RxNorm identity candidate per line.
- `relationship-edges.ndjson`: one source-coded CPC relationship per line; it is not interpreted as clinical evidence.

## Explicit non-actions

This repair does not write to the medical catalogue or any database. It does not activate clinical information, dosing, interactions, prices, Iraqi registration, or injectable preparation instructions. No migration, Git commit/push, TgCloud push, or bot deployment is performed.
