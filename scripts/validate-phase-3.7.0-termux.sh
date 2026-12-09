#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
LOG_DIR="${TMPDIR:-/tmp}/rxora-phase-3.7.0-validation"
mkdir -p "$LOG_DIR"

echo '== Phase 3.7.0 focused tests =='
node --test tests/iq-product-verification.test.js

echo '== Full repository tests =='
npm test >"$LOG_DIR/tests.log" 2>&1 || { tail -n 100 "$LOG_DIR/tests.log"; exit 1; }
grep -E '(tests|pass|fail) [0-9]+' "$LOG_DIR/tests.log" | tail -n 6 || true

echo '== Production build =='
npm run build >"$LOG_DIR/build.log" 2>&1 || { tail -n 100 "$LOG_DIR/build.log"; exit 1; }
grep -E 'modules transformed|built in' "$LOG_DIR/build.log" | tail -n 5 || true

echo '== Whitespace validation =='
git diff --check

echo 'PHASE 3.7.0 VALIDATION: PASS'
echo 'No database migration, TgCloud push, webhook change, or deployment was performed.'
