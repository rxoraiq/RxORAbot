#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
APP="${1:-$HOME/RxORA-Telegram-Serverless-V2}"
cd "$APP" || exit 1

echo '===== WORKER SYNTAX ====='
node --check cloudflare/ai-gateway/src/core.js
node --check cloudflare/ai-gateway/src/index.js

echo '===== WORKER ROUTING AND SECURITY TESTS ====='
node --test tests/ai-gateway.test.js

echo '===== FULL TEST SUITE ====='
npm test

echo '===== TYPESCRIPT CHECK ====='
npx tsc --noEmit

echo '===== PRODUCTION BUILD ====='
npm run build

echo '===== WRANGLER CONFIG CHECK ====='
node --input-type=module <<'NODE'
import fs from 'node:fs';
const config = JSON.parse(fs.readFileSync('cloudflare/ai-gateway/wrangler.jsonc', 'utf8'));
if (!config.durable_objects?.bindings?.some((item) => item.name === 'AI_REGISTRY' && item.class_name === 'AIRegistry')) throw new Error('AI_REGISTRY binding missing');
if (!config.migrations?.some((item) => item.new_sqlite_classes?.includes('AIRegistry'))) throw new Error('SQLite migration missing');
console.log('Wrangler JSON and SQLite migration valid');
NODE

echo '===== WHITESPACE CHECK ====='
git diff --check

echo '===== VALIDATION COMPLETE ====='
