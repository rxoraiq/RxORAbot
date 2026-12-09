# RxORA Phase 3 — Batch 3.3 Trust Layer Foundation

This patch layers onto the existing Phase 3 Batch 1 + Batch 2 project. It does not replace the repository, `.git`, `.tgcloud`, private owner configuration, environment files or credentials.

## Apply on Termux

1. Download `RxORA-Phase3-Batch3.3-Trust-Layer-Patch.zip` to Android Downloads.
2. Stop the local Vite preview with `Ctrl+C`.
3. Run:

```bash
cd ~/RxORA-Telegram-Serverless-V2 || exit 1
unzip -t ~/storage/downloads/RxORA-Phase3-Batch3.3-Trust-Layer-Patch.zip || exit 1
unzip -o ~/storage/downloads/RxORA-Phase3-Batch3.3-Trust-Layer-Patch.zip -d .
npm test
npm run build
```

4. If both pass, run the local preview and inspect the Patient & Medication Review tab in English and Arabic, including Dark and Black themes.

## Included

- Versioned fail-closed Trust Layer registry.
- Transparent unavailable status for drug monographs, interactions, contraindications, special populations, renal/hepatic adjustments, pediatric dosing, alternatives and regional prices.
- Trust Layer status panel in Patient & Medication Review.
- Strict validation of dose-basis and infusion-duration-unit enums.
- Automated tests.

## Important

No drug reference is connected in this batch. The interface must continue to say checks are unavailable. Do not enter real patient information in local preview. No database migration, TgCloud push, webhook update, Git commit or Git push is part of this patch. Preserve `.tgcloud` and `tgcloud/lib/private-config.js`.
