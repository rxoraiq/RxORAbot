# Apply - Phase 3 Medical Knowledge Foundation

This patch adds new files only. It does not overwrite existing application files or alter the database schema.

```bash
cd ~/RxORA-Telegram-Serverless-V2 || exit 1

unzip -t ~/storage/downloads/RxORA-Phase3-Medical-Knowledge-Foundation-Patch.zip || exit 1

unzip -o ~/storage/downloads/RxORA-Phase3-Medical-Knowledge-Foundation-Patch.zip -d .

npm test

node --check tgcloud/lib/medical-knowledge/source-registry.js
node --check tgcloud/lib/medical-knowledge/contracts.js
node --check tgcloud/lib/medical-knowledge/index.js

node -e "for (const f of ['tgcloud/lib/medical-knowledge/medications.catalog.json','tgcloud/lib/medical-knowledge/medication-record.schema.json','tgcloud/lib/medical-knowledge/price-observation.schema.json']) JSON.parse(require('node:fs').readFileSync(f,'utf8')); console.log('Medical knowledge JSON valid')"

npm run build
```

Expected tests after applying this patch: 44 passing, 0 failing, assuming the same project files and previously passing 30-test baseline.

Do not run `tgcloud push`, `tgcloud migrate`, Git commit or Git push as part of this patch. There are no database schema changes.
