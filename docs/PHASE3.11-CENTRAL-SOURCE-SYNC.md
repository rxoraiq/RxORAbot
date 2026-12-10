# Phase 3.11.1 — Local, pinned central-source release

## Decision
The central `RxORA-Medical-Sources` repository remains private and remains the authoring source of truth. The bot no longer downloads its manifest, catalog or source records from `raw.githubusercontent.com` at runtime. A local build step reads the authenticated Git checkout and generates `tgcloud/lib/medical-knowledge/central-source-release.js` for the application release.

This keeps the architecture at two repositories and removes GitHub availability and repository visibility from the bot's per-request path.

## Build the local release
Run from the RxORA application repository:

```bash
SRC="$HOME/storage/downloads/RxORA-Medical-Sources-git-20261210-094116"
git -C "$SRC" fetch origin main
node scripts/build-central-source-release.mjs "$SRC"
```

The builder is pinned to central commit `3de458c7941eb76a6a7e3cd2ade9ca40e1ba8d70` and release `phase-3.10.1`. It fails closed if the central repository is dirty, the commit differs, a source path/order changes, a fingerprint differs, a policy is false/missing, or the catalog is not the intentionally empty Iraq snapshot.

The generated module includes only the manifest, empty catalog and five source metadata JSON records. It does not include PDFs, extracted page text, copied monographs, doses or patient records. The builder checks source page counts, PDF SHA-256 fingerprints, rights status and the three disabled content/clinical flags for every source.

## Runtime behavior
`central-source-sync.js` validates and exposes the statically bundled release. The compatibility task `syncCentralMedicalSources` now only reports/validates this local bundle. It performs no HTTP request, KV write, database write, migration or deployment.

Runtime summary must remain:
- release `phase-3.10.1`
- 5 sources / 4,352 indexed pages
- 0 medication catalogue records
- 0 clinical facts
- clinical activation disabled
- catalogue import disabled
- no GitHub request required at runtime

## Clinical and rights boundary
Source metadata is not clinical content. The empty catalogue remains empty. No imported PDF text, copyrighted monograph, injectable instruction, dose or clinical fact is enabled by this release. The WHO annex has a non-commercial CC BY-NC-SA licence; the other records retain their specific copyright/permission restrictions. Do not treat metadata synchronization as permission to reproduce or commercially ingest source content.

## Commands

```bash
node scripts/build-central-source-release.mjs "$SRC"
bash scripts/validate-phase-3.11-termux.sh
npx tgcloud run tasks/syncCentralMedicalSources '{}'
```

The task is a runtime smoke check only. Do not run `tgcloud push` or a migration as part of this phase. Review `npx tgcloud status` and `npx tgcloud diff` separately before any deployment decision.
