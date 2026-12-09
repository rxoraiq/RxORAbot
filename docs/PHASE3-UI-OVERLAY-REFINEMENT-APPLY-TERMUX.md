# Apply — Phase 3 UI Overlay Refinement

This patch is intended for a project that already has `Phase3-UI-Refinement` and `Phase3-UI-Overlay-Fix` applied.

From the project root in Termux:

```bash
cd ~/RxORA-Telegram-Serverless-V2 || exit 1

unzip -t ~/storage/downloads/RxORA-Phase3-UI-Overlay-Refinement-Patch.zip || exit 1

BACKUP=~/storage/downloads/RxORA-UI-OVERLAY-REFINEMENT-BACKUP-$(date +%Y%m%d-%H%M%S)
mkdir -p "$BACKUP/miniapp/src"
cp miniapp/src/MedicalCalculationWorkspace.tsx "$BACKUP/miniapp/src/"
cp miniapp/src/styles.css "$BACKUP/miniapp/src/"

unzip -o ~/storage/downloads/RxORA-Phase3-UI-Overlay-Refinement-Patch.zip -d .

npm test
npm run build
npm run preview -- --host 127.0.0.1
```

Open `http://127.0.0.1:4173/` on the same device.

## Verify visually

1. Open a numeric keypad. The keypad panel must remain opaque while the page behind it remains recognizable and is no longer blurred.
2. In Patient & medication review, open a select inside Patient information or Health context. Its options must be opaque and must render above the next section.
3. Open Patient information, then Health context, then Medication & prescription information. Only the most recently opened section should remain expanded.
4. Enter values in multiple sections, collapse and reopen them, and confirm the values remain present.
5. Open a second select while one is already open. The first menu should close.
6. Repeat in dark, light, and black themes if available.

If `npm test` or `npm run build` fails, do not deploy. Restore the two backed-up files from `$BACKUP/miniapp/src/` and send the error output.

This patch does not deploy to TgCloud and does not run migrations or Git operations.
