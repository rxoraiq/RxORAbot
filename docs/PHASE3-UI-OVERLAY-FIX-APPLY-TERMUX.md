# Apply — Phase 3 UI Overlay Fix

This patch is intended for a project that already has Phase 3 Batch 2.1 and `Phase3-UI-Refinement` applied.

```bash
cd ~/RxORA-Telegram-Serverless-V2 || exit 1

unzip -t ~/storage/downloads/RxORA-Phase3-UI-Overlay-Fix-Patch.zip || exit 1

BACKUP=~/storage/downloads/RxORA-UI-OVERLAY-BACKUP-$(date +%Y%m%d-%H%M%S)
mkdir -p "$BACKUP/miniapp/src"
cp miniapp/src/MedicalCalculationWorkspace.tsx "$BACKUP/miniapp/src/"
cp miniapp/src/styles.css "$BACKUP/miniapp/src/"

unzip -o ~/storage/downloads/RxORA-Phase3-UI-Overlay-Fix-Patch.zip -d .

npm test
npm run build
npm run preview -- --host 127.0.0.1
```

Open `http://127.0.0.1:4173/` on the same phone and verify:
1. Open a numeric field: the keypad sheet itself must be a solid panel, not transparent. The page behind it may be dimmed and blurred, but must not show through the keypad panel.
2. Open the medical tool picker and each medical dropdown: the menu background must be opaque in dark, light and black themes.
3. Check that the open menu appears above adjacent cards and remains readable near the bottom navigation.

If a test or build fails, do not deploy. Restore the two files from the timestamped backup or send the complete error output for review.

No database migration, Git commit/push, TgCloud push, or deployment is included in this patch.
