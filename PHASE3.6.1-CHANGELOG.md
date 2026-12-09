# Phase 3.6.1 — Open identity enrichment

- Added a DailyMed v2 SPL metadata adapter for documented JSON response formats.
- Added a PubChem PUG-REST chemical-property adapter with contributor-level licensing/provenance gates.
- Added a sequential, rate-limited fetch script that writes review-only candidate data and SHA-256 response hashes outside the repository when run with an external output path.
- Added tests for valid, malformed, duplicate, and unsupported payloads.
- Updated the source registry and stable medical-knowledge exports.
- Preserved US/global reference-only scope; no Iraqi registration or availability inference.
- No label body, monograph, dosing, interaction, contraindication, injectable preparation or other clinical fact was imported.
- No catalogue/database write, schema migration, TgCloud push, webhook update or deployment.
