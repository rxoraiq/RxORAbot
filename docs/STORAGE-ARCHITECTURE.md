# RxORA storage architecture

| Data | Store | Why |
|---|---|---|
| User profile and preferences | Telegram built-in SQLite DB | Durable, queryable records |
| Policy/consent versions | Telegram built-in SQLite DB | Auditable state and query by user/type |
| Prescription metadata and parsed fields | Telegram built-in SQLite DB | Structured data, ownership-scoped queries |
| Short conversation state | Telegram KV | Small JSON values addressed by key |
| API response cache, locks, rate limits | Telegram Cache | Disposable and expiring data |
| Reminder schedule rows | Telegram built-in SQLite DB | Query by due time and status |
| Reminder dispatch work | Telegram Tasks + Schedules | Deferred/background execution |
| Raw image/PDF bytes | No permanent app storage by default | Data minimization |
| Optional user-approved file archive | Private Cloudflare R2 | Object/file storage, not relational data |

## Platform storage characteristics from Telegram's current documentation
- One SQLite-backed database per bot; persists between invocations.
- `kv` stores JSON values up to 64 KB each; keys are 1–128 allowed characters. Without TTL, values remain until deleted.
- `cache` is disposable; values can be evicted when storage is full; default lifetime is at most 30 days.
- `getFileContent`/`getFileStream` resolve Telegram `file_id`; Bot API download ceiling documented as 20 MB.
- Background tasks run at most once and do not automatically retry on exceptions.
- Cron schedules run in UTC and are not guaranteed to start at the exact second.

## Data handling rules
- Never put raw prescription text or patient identifiers into console logs.
- Store only necessary extracted fields.
- Keep a clear distinction between a literal OCR transcription and AI interpretation.
- Keep extracted values unverified until a qualified person confirms them.
- Use explicit per-user ownership filters on every read/update/delete because foreign keys are not supported by the platform database abstraction.
- Add an object storage retention/deletion job before enabling R2.
