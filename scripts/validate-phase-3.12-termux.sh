#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."

echo "===== WORKER SYNTAX AND CONFIG CHECKS ====="
node --check cloudflare/ai-gateway/src/core.js
node --check cloudflare/ai-gateway/src/index.js
node --input-type=module -e "import fs from 'node:fs'; JSON.parse(fs.readFileSync('cloudflare/ai-gateway/wrangler.jsonc','utf8')); JSON.parse(fs.readFileSync('cloudflare/ai-gateway/package.json','utf8')); console.log('Worker JSON configuration valid');"

echo "===== PHASE 3.12 AI GATEWAY TESTS ====="
node --test tests/ai-gateway.test.js

echo "===== FULL TEST SUITE ====="
npm test

echo "===== TYPESCRIPT CHECK ====="
npx tsc --noEmit

echo "===== PRODUCTION BUILD ====="
npm run build

echo "===== SCHEMA CHECK ====="
if git diff HEAD --name-only -- tgcloud/schema.js | grep -q .; then
  echo "ERROR: Phase 3.12 must not change the Telegram Serverless schema." >&2
  exit 1
fi

echo "===== WHITESPACE CHECK ====="
git diff --check

echo "===== VALIDATION COMPLETE ====="
