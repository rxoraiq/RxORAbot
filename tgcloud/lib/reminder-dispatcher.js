import { claimPendingReminder } from './reminder-delivery.js';

export const DEFAULT_REMINDER_LEASE_SECONDS = 15 * 60;
const MAX_RECOVERY_BATCH = 50;
const MAX_DUE_BATCH = 20;

async function markDeliveryUnknown({
  db, reminders, and, eq
}, reminderId) {
  return db.update(reminders)
    .set({
      status: 'delivery_unknown',
      sendingAt: 0
    })
    .where(and(
      eq(reminders.id, reminderId),
      eq(reminders.status, 'sending')
    ))
    .returning({ id: reminders.id })
    .run();
}

async function cancelClaimedReminder({ db, reminders, and, eq }, reminderId) {
  return db.update(reminders)
    .set({ status: 'cancelled', sendingAt: 0 })
    .where(and(
      eq(reminders.id, reminderId),
      eq(reminders.status, 'sending')
    ))
    .returning({ id: reminders.id })
    .run();
}

export async function recoverStaleSendingReminders({
  db,
  reminders,
  and,
  eq,
  lte,
  now = Math.floor(Date.now() / 1000),
  leaseSeconds = DEFAULT_REMINDER_LEASE_SECONDS
}) {
  if (!Number.isSafeInteger(now) || now < 0) {
    throw new TypeError('Invalid recovery timestamp.');
  }

  if (!Number.isSafeInteger(leaseSeconds) || leaseSeconds < 60) {
    throw new TypeError('Reminder lease must be at least 60 seconds.');
  }

  const cutoff = now - leaseSeconds;

  const stale = await db.select({
    id: reminders.id
  }).from(reminders)
    .where(and(
      eq(reminders.status, 'sending'),
      lte(reminders.sendingAt, cutoff)
    ))
    .limit(MAX_RECOVERY_BATCH)
    .all();

  let recovered = 0;

  for (const reminder of stale) {
    const updated = await db.update(reminders)
      .set({
        status: 'delivery_unknown',
        sendingAt: 0
      })
      .where(and(
        eq(reminders.id, reminder.id),
        eq(reminders.status, 'sending'),
        lte(reminders.sendingAt, cutoff)
      ))
      .returning({ id: reminders.id })
      .run();

    if (Array.isArray(updated) &&
        updated.some((row) => row?.id === reminder.id)) {
      recovered += 1;
    }
  }

  return recovered;
}

export async function dispatchDueReminders({
  api,
  db,
  reminders,
  and,
  eq,
  lte,
  now = Math.floor(Date.now() / 1000),
  leaseSeconds = DEFAULT_REMINDER_LEASE_SECONDS,
  hasGranted
}) {
  if (typeof hasGranted !== 'function') {
    throw new TypeError('A consent verifier is required to dispatch reminders.');
  }

  // Recover interrupted attempts first. Never resend them automatically.
  const recovered = await recoverStaleSendingReminders({
    db, reminders, and, eq, lte, now, leaseSeconds
  });

  const due = await db.select().from(reminders)
    .where(and(
      eq(reminders.status, 'pending'),
      lte(reminders.dueAt, now)
    ))
    .limit(MAX_DUE_BATCH)
    .all();

  let sent = 0;
  let uncertain = 0;

  for (const reminder of due) {
    const claimed = await claimPendingReminder(
      { db, reminders, and, eq },
      reminder.id,
      now
    );

    if (!claimed) continue;

    // Consent is rechecked after the atomic claim and before Telegram I/O.
    const consentGranted = await hasGranted(
      reminder.tgId,
      'health_data_processing'
    );
    if (consentGranted !== true) {
      await cancelClaimedReminder({ db, reminders, and, eq }, reminder.id);
      continue;
    }

    // Keep the Telegram call separate from DB finalization.
    // A DB error after Telegram accepted the message must NOT be
    // converted into a retryable pending/failed state.
    try {
      await api.sendMessage({
        chat_id: reminder.tgId,
        text: '🔔 RxORA reminder: you have a scheduled reminder. Open RxORA to view its details.'
      });
    } catch (error) {
      console.error('Reminder delivery outcome is uncertain', {
        reminderId: reminder.id,
        type: error?.name || 'Error'
      });

      // Network failures can be ambiguous: Telegram may have accepted
      // the message before the connection failed. Do not auto-retry.
      await markDeliveryUnknown(
        { db, reminders, and, eq },
        reminder.id
      );

      uncertain += 1;
      continue;
    }

    // If this write fails, leave the row in sending.
    // The recovery sweep will later mark it delivery_unknown.
    // It must never be resent automatically.
    const finalized = await db.update(reminders)
      .set({
        status: 'sent',
        sentAt: now,
        sendingAt: 0
      })
      .where(and(
        eq(reminders.id, reminder.id),
        eq(reminders.status, 'sending')
      ))
      .returning({ id: reminders.id })
      .run();

    if (!Array.isArray(finalized) ||
        !finalized.some((row) => row?.id === reminder.id)) {
      throw new Error(
        `Reminder ${reminder.id} was sent but final state was not confirmed.`
      );
    }

    sent += 1;
  }

  return {
    checked: due.length,
    sent,
    uncertain,
    recovered
  };
}
