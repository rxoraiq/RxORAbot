#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

ROOT_DIR="$(git rev-parse --show-toplevel)"
cd "$ROOT_DIR"
TEST_LOG="${TMPDIR:-/tmp}/rxora-phase352-npm-test.log"
BUILD_LOG="${TMPDIR:-/tmp}/rxora-phase352-build.log"

FILES=(
  "tgcloud/lib/medical-knowledge/drug-interactions-duplicate-therapy.js"
  "tgcloud/lib/medical-knowledge/index.js"
  "tgcloud/lib/medical-knowledge/interaction-evidence.schema.json"
  "tests/drug-interactions-duplicate-therapy.test.js"
  "docs/PHASE3.5.2-INTERACTIONS-DUPLICATE-THERAPY.md"
  "docs/PHASE3.5.2-APPLY-TERMUX.md"
  "PHASE3.5.2-CHANGELOG.md"
  "scripts/validate-phase-3.5.2-termux.sh"
)

for file in "${FILES[@]}"; do
  [ -f "$file" ] || { echo "FAIL: missing $file"; exit 1; }
  if grep -nE '[[:blank:]]+$' "$file"; then
    echo "FAIL: trailing whitespace in $file"
    exit 1
  fi
done

node --check tgcloud/lib/medical-knowledge/drug-interactions-duplicate-therapy.js
node --check tgcloud/lib/medical-knowledge/index.js
node --check tests/drug-interactions-duplicate-therapy.test.js
node -e "JSON.parse(require('fs').readFileSync('tgcloud/lib/medical-knowledge/interaction-evidence.schema.json', 'utf8'))"
bash -n scripts/validate-phase-3.5.2-termux.sh
git diff --check

if ! npm test >"$TEST_LOG" 2>&1; then
  echo "FAIL: npm test"
  tail -n 35 "$TEST_LOG"
  exit 1
fi

if ! npm run build >"$BUILD_LOG" 2>&1; then
  echo "FAIL: npm run build"
  tail -n 35 "$BUILD_LOG"
  exit 1
fi

printf '\nPHASE 3.5.2 VALIDATION: PASS\n'
grep -E '(tests|pass|fail) [0-9]+' "$TEST_LOG" | tail -n 3 || true
grep -E 'modules transformed|built in' "$BUILD_LOG" | tail -n 2 || true
printf '\nChanged files (tracked + untracked):\n'
git status --short --untracked-files=all
