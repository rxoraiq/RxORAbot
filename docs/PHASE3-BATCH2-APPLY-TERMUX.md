# Apply RxORA Phase 3 — Batch 2 on Termux

This is a patch for the existing Phase 3 Batch 1 project. It does not include `.tgcloud`, owner-private configuration, `node_modules`, or deployment credentials.

1. Download `RxORA-Phase3-Batch2-Input-Review-Patch.zip` to Android Downloads.
2. In Termux, stop the local preview with `Ctrl+C`.
3. Run:

```bash
cd ~/RxORA-Telegram-Serverless-V2 || exit 1
unzip -t ~/storage/downloads/RxORA-Phase3-Batch2-Input-Review-Patch.zip || exit 1
unzip -o ~/storage/downloads/RxORA-Phase3-Batch2-Input-Review-Patch.zip -d .
npm test
npm run build
```

4. If the tests and build pass, open the local preview:

```bash
npm run preview -- --host 127.0.0.1
```

Then browse to `http://127.0.0.1:4173`.

## What to inspect
- Open Dose Calculator and tap a numeric field. The RxORA custom keypad should appear without opening the Android keyboard.
- Try decimal input, clear, backspace, Done, and the optional device-keyboard fallback.
- Confirm all six calculator tabs are visible in a responsive grid on a narrow phone screen.
- Open Patient & Medication Review and inspect the patient, allergy, current-medicine, kidney/liver, pregnancy/breastfeeding and prescription fields.
- Confirm that clinical checks visibly remain `Not performed` / unavailable because no trusted clinical drug database is connected.
- Check Arabic/English and Light/Dark/Black themes.

## Safety and deployment
- Patient and medication review values are session-only. They are not written to SQLite, KV, server logs or the cloud.
- Do not use real patient information in local preview.
- No schema migration is required for this patch.
- Do not run `tgcloud push`, `tgcloud migrate`, Git commit or Git push as part of this test. Deployment must remain a separately reviewed step.
