# Phase 3.11.1 — Local pinned medical-source release

- Replaced runtime anonymous Raw GitHub requests with a build-time import from the authenticated private central repository.
- Pinned the generated release to central commit `3de458c7941eb76a6a7e3cd2ade9ca40e1ba8d70` and `phase-3.10.1`.
- Added strict build checks for manifest paths/policies, actual catalog SHA-256, five source IDs, page counts, PDF SHA-256 values, rights labels, and disabled clinical/import flags.
- Bundles only seven JSON resources: manifest, empty catalog and five source metadata records. No PDF bytes or copied source text are included.
- Changed the existing sync task into a local release validation/smoke-check task. It makes no network or KV/database writes.
- Corrected catalog-policy validation to validate the actual central policy names and semantics rather than a fabricated test-fixture key.
- Kept the catalog empty, clinical activation disabled and catalogue import disabled.
- Added focused tests and a Termux validation script.
- No schema change, migration, push, webhook change, schedule or deployment is included.
