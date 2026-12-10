# Phase 3.13.8 — Migration, Backup and Recovery Plan

Status: Proposed — production migration blocked
Phase: 3.13.8-A

## 1. Non-negotiable safeguards

- Never delete the existing Registry v2 before successful verification.
- Never expose API keys to the browser or logs.
- Never commit secrets or production credential exports.
- Never run a migration against production before staging tests.
- Never change the existing Durable Object namespace identity.
- Never use git reset --hard or git clean.
- Never deploy before reviewed CI succeeds.

## 2. Backup requirements

The production Durable Object is SQLite-backed.

Before migration, capture:

1. Worker version ID.
2. Durable Object namespace ID.
3. Durable Object identity.
4. Current Registry revision.
5. Current Durable Object PITR bookmark.
6. SQLite export.
7. SHA-256 checksum.
8. Export completeness result.
9. Record-level logical inventory.
10. Backup timestamp and storage location.

The export must be stored outside the Git repository.

The backup may contain encrypted provider credentials and must
be handled as sensitive data.

## 3. Cloudflare export

Cloudflare documents the Durable Object export endpoint:

GET /accounts/{account_id}/workers/durable_objects/namespaces/{id}/export

The export API is currently documented as Beta.

The API export returns a ZIP containing:

- main.sqlite
- main.sqlite-wal

The export reflects the last write persisted to durable storage.

If the platform cannot read all history, an INCOMPLETE.txt
file may be included.

An incomplete export must fail the backup gate.

The Cloudflare CLI also documents:

cf durable-objects export

The export command must target the existing Worker class and
the exact object name used by idFromName().

Do not infer that a downloaded ZIP is automatically restorable
by uploading it to a new Durable Object.

## 4. Point-in-time recovery

SQLite-backed Durable Objects support PITR bookmarks for the
previous 30 days.

Relevant storage APIs:

- getCurrentBookmark()
- getBookmarkForTime()
- onNextSessionRestoreBookmark()

A restore is scheduled for the next Durable Object session.

The documented recovery sequence includes restarting the object
after configuring the restore bookmark.

The bookmark returned for the pre-restore point can be used
to reverse the restore.

The current production Worker does not yet expose a verified
owner-only backup bookmark operation.

A separately reviewed read-only backup-status capability must
be introduced before production migration.

It must not return registry contents or credentials.

## 5. Logical snapshot

The internal KV record values must be read through the
Durable Object's own storage API.

Do not attempt to extract application values through direct SQL
access to Cloudflare's hidden KV storage table.

A protected internal snapshot operation may enumerate the
logical KV records and transfer them to an isolated staging
Durable Object.

The snapshot must include:

- registry
- chatUsage
- all chatConsent records
- any newly introduced provider metadata records

The transfer path must never expose plaintext API keys.

Existing encrypted credential objects remain encrypted
throughout snapshot and staging transfer.

## 6. Staging migration test

Before production migration:

1. Create an isolated staging Durable Object.
2. Copy a verified logical snapshot.
3. Verify record counts and logical checksums.
4. Run migration in staging.
5. Read the resulting ProviderConnection records.
6. Read all ModelCatalog references.
7. Verify every old model maps to the correct connection.
8. Test credential decryption inside the Worker.
9. Test chat compatibility using mock provider responses.
10. Execute the migration a second time.
11. Confirm the second run is idempotent.
12. Verify rollback and forward recovery.

The staging namespace must not share writable production
storage.

## 7. Legacy credential grouping

For every legacy model:

1. Decrypt the existing encryptedKey inside the Worker.
2. Validate its provider association.
3. Calculate a keyed, domain-separated fingerprint.
4. Group only exact matching provider credentials.
5. Create one ProviderConnection per distinct credential.
6. Associate related catalog entries by providerConnectionId.
7. Verify that different keys remain separate connections.

A decryption failure blocks the migration.

No partial migration may mark the registry as complete.

## 8. Migration execution

The production migration must:

- use a versioned migration identifier
- persist progress
- verify the expected source revision
- create records idempotently
- use atomic storage updates
- preserve legacy reads
- avoid external network calls inside transactions
- validate the resulting registry
- verify each model's connection reference
- record a migration completion manifest

No old encryptedKey is deleted during the initial migration.

Legacy credential cleanup must be a separate, reviewed change
after the new connections have been proven in production.

## 9. Rollback

Before production migration:

- stop the migration if backup validation fails
- record the PITR bookmark
- record the pre-migration registry revision
- record the Worker version
- define a controlled write freeze
- test rollback on staging

If production validation fails, restore the previous Durable
Object state through the approved recovery procedure.

Do not assume rolling back Worker code restores Durable Object
data automatically.

## 10. Forward recovery

If a migration partially fails:

- preserve the old registry
- inspect the migration manifest
- identify completed connection records
- verify the source revision
- resume idempotently or restore the pre-migration state
- never delete records just to make the revision match

## 11. Required migration tests

- duplicate model credentials create one connection
- distinct provider keys remain distinct
- different providers never merge credentials
- wrong vault key fails closed
- corrupt encrypted credential blocks migration
- partial writes are recoverable
- repeated migration is idempotent
- every model resolves to a valid connection
- legacy Registry v2 remains readable
- no API key or ciphertext appears in public responses
- no secrets appear in logs
- migration rollback preserves the old registry
- forward recovery does not duplicate connections

## 12. Release gates

Phase B cannot proceed to production migration until:

- a protected backup exists outside Git
- archive integrity is verified
- logical snapshot is complete
- staging copy is validated
- migration test passes
- rollback procedure is verified
- legacy data remains readable
- owner authorization is tested
- CI succeeds

No production migration is part of Phase 3.13.8-A.
