# Applying RxORA Phase 3 — Batch 1 on Termux

## Before extracting

1. Keep the current project folder as your working copy.
2. Do not delete the hidden `.tgcloud` folder or your local `tgcloud/lib/private-config.js`.
3. The supplied source ZIP intentionally does not include `.tgcloud`, CLI credentials, remote snapshots or private owner configuration.
4. Make a backup of the current project before overwriting source files.

## Apply the source update

Download `RxORA-Phase3-Batch1-Source.zip` to the phone's Downloads folder, then run:

```bash
cd ~/RxORA-Telegram-Serverless-V2
cp miniapp/src/App.tsx ~/storage/downloads/App.tsx.before-phase3-batch1
cp miniapp/src/styles.css ~/storage/downloads/styles.css.before-phase3-batch1
unzip -o ~/storage/downloads/RxORA-Phase3-Batch1-Source.zip -d ~/RxORA-Telegram-Serverless-V2
npm ci
npm test
npm run build
```

The archive does not remove local files that are absent from the archive. Keep your local `.tgcloud` and private owner configuration in place.

## Release boundary

This update is source-only. Do not run `tgcloud push`, `tgcloud migrate`, Git commit or Git push until the local tests and build pass and the changes have been reviewed. No schema migration is required for Batch 1.
