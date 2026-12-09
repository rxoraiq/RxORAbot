# Phase 3.5.1 — Apply and validate in Termux

This is an overlay for the merged Phase 3.4 main branch. Use a separate worktree and do not replace `.git`, `.tgcloud`, `.env`, `tgcloud/lib/private-config.js`, credentials or local RxNorm archives.

```bash
cd ~/RxORA-Telegram-Serverless-V2 || exit 1
git fetch origin || exit 1
git worktree add -b phase-3.5-safety-foundation-20261210 ../RxORA-Phase3.5-safety origin/main || exit 1
cd ../RxORA-Phase3.5-safety || exit 1

unzip -t ~/storage/downloads/RxORA-Phase3.5-Batch1-Drug-Safety-Framework-Patch.zip || exit 1
unzip -o ~/storage/downloads/RxORA-Phase3.5-Batch1-Drug-Safety-Framework-Patch.zip -d . || exit 1

# Apply the minimal clinical-domain contract addition.
git apply PHASE3.5-duplicate-therapy-domain.patch || exit 1
rm -f PHASE3.5-duplicate-therapy-domain.patch

if [ -d ../RxORA-Telegram-Serverless-V2/node_modules ]; then
  ln -s ../RxORA-Telegram-Serverless-V2/node_modules node_modules
else
  npm install || exit 1
fi

npm test || exit 1
npm run build || exit 1
git diff --check || exit 1
git status --short --branch
git diff --stat
```

Review all changed files. Confirm no schema, migration, medical catalog, private configuration, RxNorm archive or production data changed.

Only after tests, build and diff review pass:

```bash
git add tgcloud/lib/medical-knowledge/drug-safety-engine.js \
  tgcloud/lib/medical-knowledge/index.js \
  tgcloud/lib/medical-knowledge/contracts.js \
  tests/drug-safety-engine.test.js \
  docs/PHASE3.5-DRUG-SAFETY-FOUNDATION.md \
  docs/PHASE3.5-APPLY-TERMUX.md \
  PHASE3.5-CHANGELOG.md

git diff --cached --check || exit 1
git commit -m "Add fail-closed drug safety framework foundation"
git push -u origin phase-3.5-safety-foundation-20261210
```

No `tgcloud migrate`, `tgcloud push`, production import or clinical activation is permitted in this batch.
