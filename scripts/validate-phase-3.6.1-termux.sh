#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
LOG_DIR="${TMPDIR:-/tmp}/rxora-phase-3.6.1-validation"
mkdir -p "$LOG_DIR"
TEST_LOG="$LOG_DIR/tests.log"
BUILD_LOG="$LOG_DIR/build.log"

echo '== Phase 3.6.1 focused adapter tests =='
node --test tests/medical-open-source-adapters.test.js

echo '== Full repository tests =='
npm test >"$TEST_LOG" 2>&1 || { tail -n 80 "$TEST_LOG"; exit 1; }
grep -E '(tests|pass|fail) [0-9]+' "$TEST_LOG" | tail -n 5 || true

echo '== Production build =='
npm run build >"$BUILD_LOG" 2>&1 || { tail -n 80 "$BUILD_LOG"; exit 1; }
grep -E 'modules transformed|built in' "$BUILD_LOG" | tail -n 5 || true

echo '== Whitespace / patch validation =='
git diff --check

echo 'PHASE 3.6.1 VALIDATION: PASS'
echo 'No database migration, TgCloud push, webhook change, or deployment was performed.'
