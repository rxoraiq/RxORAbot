#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
LOG_DIR="${TMPDIR:-/tmp}/rxora-phase-3.8.0-validation"
mkdir -p "$LOG_DIR"
TEST_LOG="$LOG_DIR/tests.log"
BUILD_LOG="$LOG_DIR/build.log"

echo '== Phase 3.8.0 focused staging tests =='
node --test tests/iq-product-verification-staging.test.js

echo '== Full repository tests =='
npm test >"$TEST_LOG" 2>&1 || { tail -n 100 "$TEST_LOG"; exit 1; }
grep -E '(tests|pass|fail) [0-9]+' "$TEST_LOG" | tail -n 5 || true

echo '== Production build =='
npm run build >"$BUILD_LOG" 2>&1 || { tail -n 100 "$BUILD_LOG"; exit 1; }
grep -E 'modules transformed|built in' "$BUILD_LOG" | tail -n 5 || true

echo '== Whitespace validation =='
git diff --check

echo 'PHASE 3.8.0 VALIDATION: PASS'
echo 'No catalogue write, database migration, TgCloud push, webhook change, or deployment was performed.'
