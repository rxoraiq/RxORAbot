# Phase 3.11.0 changelog

- Add a pinned metadata-only synchronizer for central release `phase-3.10.1`.
- Validate the central manifest, exact five-source inventory, source metadata, page counts, rights metadata and original PDF SHA-256 fingerprints.
- Verify the empty catalog snapshot SHA-256 with Web Crypto.
- Store the verified metadata-only release bundle in Telegram Serverless KV and promote the active pointer last.
- Fail closed on non-empty catalog data, mismatched source hashes, invalid policies, failed fetches or oversized KV payloads.
- Add injected-dependency unit tests for success, tampering, fail-closed behavior and safe pointer promotion.
- Add a manually invoked task; no cron schedule, database schema, migration, webhook, deployment or clinical activation is changed.
