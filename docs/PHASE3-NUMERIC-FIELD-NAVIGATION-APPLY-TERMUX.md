# Apply — Numeric Field Navigation & Preview

Run from the project root in Termux:

```bash
cd ~/RxORA-Telegram-Serverless-V2 || exit 1
unzip -t ~/storage/downloads/RxORA-Phase3-Numeric-Field-Navigation-Patch.zip || exit 1
BACKUP=~/storage/downloads/RxORA-NUMERIC-NAV-BACKUP-$(date +%Y%m%d-%H%M%S)
mkdir -p "$BACKUP/miniapp/src"
cp miniapp/src/MedicalCalculationWorkspace.tsx "$BACKUP/miniapp/src/"
cp miniapp/src/styles.css "$BACKUP/miniapp/src/"
unzip -o ~/storage/downloads/RxORA-Phase3-Numeric-Field-Navigation-Patch.zip -d .
npm test
npx tsc --noEmit
npm run build
npm run preview -- --host 127.0.0.1
```

If validation fails, restore the two source files from the backup folder. Do not deploy or push as part of this patch.
