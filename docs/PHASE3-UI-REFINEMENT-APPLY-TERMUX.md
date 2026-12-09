# RxORA — Phase 3 UI Refinement Patch

Apply this patch only on the project where the Batch 3.3 Trust Layer module is already installed and Phase 3 Batch 2.1 has been applied. Batch 2.1 is the newer overlay for files shared with Batch 3.3. Do not extract the older Batch 3.3 archive over Batch 2.1. The previous report of 30 passing tests/build applies to the user's Batch 2.1 run, not to this new UI patch.

```bash
cd ~/RxORA-Telegram-Serverless-V2 || exit 1

ARCHIVE=~/storage/downloads/RxORA-Phase3-UI-Refinement-Patch.zip
unzip -t "$ARCHIVE" || exit 1

BACKUP=~/storage/downloads/RxORA-UI-REFINEMENT-BACKUP-$(date +%Y%m%d-%H%M%S)
mkdir -p "$BACKUP/miniapp/src"
cp miniapp/src/MedicalCalculationWorkspace.tsx "$BACKUP/miniapp/src/"
cp miniapp/src/styles.css "$BACKUP/miniapp/src/"

unzip -o "$ARCHIVE" -d . || exit 1
npm test || exit 1
npm run build || exit 1
npm run preview -- --host 127.0.0.1
```

## Visual checks
1. Open the calculator selector and switch between all six tools.
2. Open each select field and verify the custom list uses the selected theme and RTL direction. Test tapping outside and Escape.
3. In Unit Converter, choose Mass then Volume; verify source and destination choices stay within the selected category.
4. Open Patient & Medication Review. Verify patient details open first, the other sections collapse, and completion counts update when fields are entered.
5. Verify the Trust Layer remains explicitly Not connected / Unavailable and never implies a negative interaction check or safety clearance.
6. Open the numeric keypad in Arabic and English; verify the key order is stable, Escape closes it, and the active field/unit remain visible.
7. Scroll to the bottom on a phone; verify no content or warnings are hidden behind the fixed navigation.
8. Check Dark, Light and Black themes and both Arabic and English.

No `tgcloud push`, `tgcloud migrate`, Git commit or Git push is part of this patch.
