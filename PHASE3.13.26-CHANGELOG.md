# Phase 3.13.26

- Added timestamped reminder sending leases.
- Added stale-send recovery to `delivery_unknown`.
- Separated Telegram send failures from database finalization failures.
- Prevented automatic retry of ambiguous delivery outcomes.
- Added tests for expired leases, legacy rows, overlapping dispatchers,
  Telegram errors, and database finalization failures.
- Reminder scheduler remains disabled.
- No production migration or deployment is included.
