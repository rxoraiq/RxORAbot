#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail
cd "$(dirname "$0")/.."

EXPECTED_BRANCH="phase-3.11.0-central-source-sync-20261210"
ACTUAL_BRANCH="$(git branch --show-current)"
if [[ "$ACTUAL_BRANCH" != "$EXPECTED_BRANCH" ]]; then
  echo "Expected branch $EXPECTED_BRANCH; found $ACTUAL_BRANCH" >&2
  exit 1
fi

echo "===== PHASE 3.11.1 FOCUSED TESTS ====="
node --test tests/central-source-sync.test.js

echo "===== FULL TEST SUITE ====="
npm test

echo "===== PRODUCTION BUILD ====="
npm run build

echo "===== SCHEMA UNCHANGED ====="
git diff --exit-code -- tgcloud/schema.js

echo "===== WHITESPACE CHECK ====="
git diff --check

echo "===== VALIDATION COMPLETE ====="
