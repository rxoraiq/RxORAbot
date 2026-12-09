#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

# NLM RxNorm Current Prescribable Content monthly release: 2026-12-07.
# This is the public-domain CPC subset, not the licensed full RxNorm release.
RELEASE="2026-12-07"
ARCHIVE_NAME="RxNorm_full_prescribe_12072026.zip"
ARCHIVE_MD5="39d54c59bc981c02b063b8f053d0bcc4"
ARCHIVE_URL="https://download.nlm.nih.gov/rxnorm/${ARCHIVE_NAME}"
BASE_DIR="${RXORA_MEDICAL_SOURCE_DIR:-$HOME/storage/downloads/rxora-medical-sources}"
RELEASE_DIR="$BASE_DIR/rxnorm-cpc-$RELEASE"
EXTRACT_DIR="$RELEASE_DIR/extracted"
BATCH_DIR="$RELEASE_DIR/staging"
ZIP_PATH="$RELEASE_DIR/$ARCHIVE_NAME"
BATCH_PATH="$BATCH_DIR/rxnorm-cpc-$RELEASE.json"

for tool in curl unzip md5sum node; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "Missing required tool: $tool" >&2
    echo "In Termux, install required packages with: pkg install curl unzip coreutils nodejs" >&2
    exit 1
  }
done

mkdir -p "$RELEASE_DIR" "$EXTRACT_DIR" "$BATCH_DIR"

if [ ! -f "$ZIP_PATH" ]; then
  echo "Downloading official NLM RxNorm CPC release $RELEASE ..."
  curl --fail --location --retry 3 --retry-delay 2 --connect-timeout 30 \
    --output "$ZIP_PATH.part" "$ARCHIVE_URL"
  mv "$ZIP_PATH.part" "$ZIP_PATH"
else
  echo "Using existing archive: $ZIP_PATH"
fi

printf '%s  %s\n' "$ARCHIVE_MD5" "$ZIP_PATH" | md5sum --check --status || {
  echo "MD5 checksum mismatch. The archive will not be extracted or imported." >&2
  rm -f "$ZIP_PATH"
  exit 1
}

echo "NLM checksum verified. Extracting only the CPC release files ..."
unzip -o -q "$ZIP_PATH" -d "$EXTRACT_DIR"

find_rrf() {
  local name="$1"
  find "$EXTRACT_DIR" -type f -name "$name" -print -quit
}
CONSO_PATH="$(find_rrf RXNCONSO.RRF)"
REL_PATH="$(find_rrf RXNREL.RRF)"
SAT_PATH="$(find_rrf RXNSAT.RRF)"
if [ -z "$CONSO_PATH" ] || [ -z "$REL_PATH" ] || [ -z "$SAT_PATH" ]; then
  echo "The archive is missing one or more expected CPC RRF files." >&2
  exit 1
fi

RRF_DIR="$EXTRACT_DIR"
mkdir -p "$RRF_DIR/rrf-root"
cp "$CONSO_PATH" "$REL_PATH" "$SAT_PATH" "$RRF_DIR/rrf-root/"

node scripts/medical-knowledge-build-rxnorm-batch.js \
  "$RRF_DIR/rrf-root" "$RELEASE" "$BATCH_PATH" "$ZIP_PATH"

echo
echo "Previewing the batch. This does not write to the catalogue or database ..."
node scripts/medical-knowledge-import-preview.js "$BATCH_PATH"

echo
echo "Completed without database writes."
echo "Archive: $ZIP_PATH"
echo "Staging batch: $BATCH_PATH"
echo "Keep this source archive and its checksum for audit and future updates."
