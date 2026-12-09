# Phase 3.5.2 — Apply and validate in Termux

This is an overlay for the isolated `phase-3.5.2-interactions-duplicate-20261210` worktree. It does not replace `.git`, `.tgcloud`, credentials, `tgcloud/lib/private-config.js`, RxNorm archives, existing source records or production data.

## Apply

```bash
cd ~/RxORA-Phase3.5.2 || exit 1
unzip -t ~/storage/downloads/RxORA-Phase3.5.2-Interactions-Duplicate-Therapy-Patch.zip || exit 1
unzip -o ~/storage/downloads/RxORA-Phase3.5.2-Interactions-Duplicate-Therapy-Patch.zip -d . || exit 1
```

Review the index export diff and new source/tests/docs. Do not overwrite any unexpected local changes.

## Validate

```bash
npm test || exit 1
npm run build || exit 1
git diff --check || exit 1
git status --short --branch
git diff --stat
git status --short --untracked-files=all
```

## Git safety

Stage only:
- `tgcloud/lib/medical-knowledge/drug-interactions-duplicate-therapy.js`
- `tgcloud/lib/medical-knowledge/index.js`
- `tests/drug-interactions-duplicate-therapy.test.js`
- `tgcloud/lib/medical-knowledge/interaction-evidence.schema.json`
- `docs/PHASE3.5.2-INTERACTIONS-DUPLICATE-THERAPY.md`
- `docs/PHASE3.5.2-APPLY-TERMUX.md`
- `PHASE3.5.2-CHANGELOG.md`
- `scripts/validate-phase-3.5.2-termux.sh`

Do not stage `node_modules`, private configuration, credentials, RxNorm archives or generated NDJSON. Do not run `tgcloud migrate` or `tgcloud push`.

For concise validation output after applying the ZIP, run:

```bash
bash scripts/validate-phase-3.5.2-termux.sh
```

The script stores full logs under `${TMPDIR:-/tmp}` and prints only the test summary, build summary and file status. On failure it prints the last 35 relevant log lines.
- `tgcloud/lib/medical-knowledge/interaction-evidence.schema.json`
