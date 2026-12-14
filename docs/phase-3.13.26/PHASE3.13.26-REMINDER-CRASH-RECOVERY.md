# Phase 3.13.26 — Reminder Crash Recovery

## Scope

This phase builds on Phase 3.13.25 and adds a timestamped sending lease.

- A pending reminder is claimed conditionally.
- The claim records `sendingAt`.
- Expired sending attempts transition to `delivery_unknown`.
- Ambiguous Telegram transport errors transition to `delivery_unknown`.
- A successful Telegram send is finalized separately in the database.
- A failed final database write leaves the row in `sending` for later recovery.
- `delivery_unknown` is never automatically retried.

## Why delivery_unknown exists

Telegram Bot API sendMessage does not provide an idempotency key for ordinary
message sends. If Telegram accepts a message but the connection or database
fails before the application records success, the application cannot reliably
know whether the user received it.

Automatically retrying that state could create duplicate notifications.
Automatically marking it sent could hide a notification that was never delivered.

The conservative state is therefore `delivery_unknown`, requiring an explicit
future user-facing review/retry policy.

## Lease

Default lease: 15 minutes.

Expired `sending` rows are transitioned conditionally to `delivery_unknown`.
The timestamp and status are both checked during the update to avoid overwriting
a newer state.

Legacy `sending` rows receive `sendingAt = 0` through the schema default and
are therefore eligible for recovery after the schema migration.

## Database migration

This phase adds `reminders.sending_at`.

The schema change requires a reviewed TgCloud schema deployment and migration.
Do not enable the reminder schedule or run production migration as part of this
PR. Inspect `npx tgcloud status` and `npx tgcloud diff` first, then perform the
schema deployment and migration only after explicit approval.

## Safety boundary

This phase does not provide exactly-once Telegram delivery. It prevents blind
automatic retries of ambiguous sends and makes interrupted delivery visible.
