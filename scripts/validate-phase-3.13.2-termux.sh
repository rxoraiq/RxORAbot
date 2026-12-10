#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
APP="${1:-$HOME/RxORA-Telegram-Serverless-V2}"
cd "$APP" || exit 1

echo '===== WORKER SYNTAX ====='
node --check cloudflare/ai-gateway/src/core.js
node --check cloudflare/ai-gateway/src/index.js
node --check tests/ai-gateway.test.js

echo '===== CONSENT AND CHAT SAFETY TESTS ====='
node --test tests/ai-gateway.test.js

echo '===== FULL PROJECT TESTS ====='
npm test

echo '===== TYPESCRIPT CHECK ====='
npx tsc --noEmit

echo '===== PRODUCTION BUILD ====='
npm run build

echo '===== WRANGLER CONFIG AND SECRET DECLARATIONS ====='
node --input-type=module <<'NODE'
import fs from 'node:fs';
const config = JSON.parse(fs.readFileSync('cloudflare/ai-gateway/wrangler.jsonc', 'utf8'));
const bindings = config.durable_objects?.bindings || [];
const migrations = config.migrations || [];
const required = new Set(config.secrets?.required || []);
if (!bindings.some((item) => item.name === 'AI_REGISTRY' && item.class_name === 'AIRegistry')) throw new Error('AI_REGISTRY binding missing');
if (!migrations.some((item) => item.new_sqlite_classes?.includes('AIRegistry'))) throw new Error('AIRegistry SQLite migration missing');
for (const name of ['OWNER_TELEGRAM_IDS', 'VAULT_ENCRYPTION_KEY']) {
  if (!required.has(name)) throw new Error(`Missing secrets.required declaration: ${name}`);
}
const origin = String(config.vars?.APP_ORIGIN || '');
const botId = String(config.vars?.TELEGRAM_BOT_ID || '');
if (!/^https:\/\//.test(origin)) throw new Error('APP_ORIGIN must be HTTPS');
if (!/^\d{5,20}$/.test(botId)) console.log('DEPLOYMENT_NOT_READY: numeric TELEGRAM_BOT_ID is still required before remote deployment.');
const worker = fs.readFileSync('cloudflare/ai-gateway/src/index.js', 'utf8');
const client = fs.readFileSync('miniapp/src/aiGateway.ts', 'utf8');
const workerVersion = worker.match(/CHAT_PRIVACY_POLICY_VERSION\s*=\s*'([^']+)'/)?.[1];
const clientVersion = client.match(/AI_CHAT_PRIVACY_POLICY_VERSION\s*=\s*'([^']+)'/)?.[1];
if (!workerVersion || workerVersion !== clientVersion) throw new Error('Mini App and Worker chat privacy policy versions do not match.');
console.log('Wrangler JSON, SQLite migration, required Worker secrets, and chat privacy version valid');
NODE

echo '===== WHITESPACE CHECK ====='
git diff --check

echo '===== PHASE 3.13.2 VALIDATION COMPLETE ====='
