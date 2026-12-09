# Phase 3.4 — Apply and validate in Termux

This is an overlay patch for the existing V2.3.1 repository. It does not replace the repository, `.git`, `.tgcloud`, `tgcloud/lib/private-config.js`, credentials, RxNorm archives or knowledge-base data.

## Recommended isolated application
Use a separate Git worktree so existing local edits in the current project directory are not overwritten.

```bash
cd ~/RxORA-Telegram-Serverless-V2 || exit 1

git fetch origin || exit 1
git worktree add -b phase-3.4-validation-20261210 ../RxORA-Phase3.4-validation origin/main || exit 1
cd ../RxORA-Phase3.4-validation || exit 1

unzip -t ~/storage/downloads/RxORA-Phase3.4-Final-Medical-Calculation-Validation-Patch.zip || exit 1
unzip -o ~/storage/downloads/RxORA-Phase3.4-Final-Medical-Calculation-Validation-Patch.zip -d . || exit 1

# Reuse the existing dependency installation without touching the original worktree.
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

If the worktree directory or branch already exists, stop and inspect it instead of deleting it or forcing a checkout. Do not copy `.tgcloud` or private owner configuration into the worktree; this phase does not deploy.

## Expected review
- Confirm the full test suite passes.
- Confirm Vite production build succeeds.
- Review the diff and ensure it contains only the Phase 3.4 files.
- Confirm no schema, migration, production knowledge, RxNorm archive or owner configuration files changed.

## Not part of this patch
- Do not run `tgcloud migrate`.
- Do not run `tgcloud push` or any deploy workflow.
- Do not activate clinical records or patient-specific dose recommendations.
- Do not commit or merge until tests, build and diff review are successful.
