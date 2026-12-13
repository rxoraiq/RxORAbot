# Phase 3.13.14 — Root CI lockfile reproducibility

## Changed
- Synchronize the root `package-lock.json` package metadata with the current root `package.json` version `2.3.1`.
- Switch the root GitHub Actions install from mutable `npm install` to lockfile-enforcing `npm ci --no-audit --no-fund`.
- Keep Node.js 22 and the separate AI Gateway lockfile / `npm ci` installation unchanged.

## Validation
- The root lockfile dependency and devDependency declarations were compared with `package.json` and match exactly.
- The CI workflow itself is the acceptance gate: root `npm ci`, tests, build, Gateway `npm ci`, Gateway tests, and Wrangler dry-run must all pass.

## Safety
- No dependency versions or package manifests changed.
- No deployment, secrets, production data, schema, or runtime behavior changed.
