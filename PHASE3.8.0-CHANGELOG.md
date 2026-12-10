# Phase 3.8.0 — Iraq verification staging

- Added a deterministic offline review-packet builder for Phase 3.7.0 GUDEA candidate records.
- Revalidates source, provenance, outcomes, review flags, and nested field allowlists.
- Collapses identical candidate IDs and quarantines conflicting payloads sharing an ID.
- Adds a local CLI that reads candidate JSON and writes output only outside the Git repository without overwriting existing files.
- Adds focused tests, documentation, and a Termux validation script.
- No production catalogue writes, patient data handling, database migration, network requests, TgCloud push, webhook change, or deployment.
