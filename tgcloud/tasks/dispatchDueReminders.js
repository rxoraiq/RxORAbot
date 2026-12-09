import { api, db } from 'sdk';
import { and, eq, lte } from 'sdk/db';
import { reminders } from '../schema.js';

export default async function () {
  const now = Math.floor(Date.now() / 1000);
  const due = await db.select().from(reminders)
    .where(and(eq(reminders.status, 'pending'), lte(reminders.dueAt, now)))
    .limit(20)
    .all();

  let sent = 0;
  let failed = 0;

  for (const reminder of due) {
    // Claim the row before sending to reduce duplicate notifications from overlapping invocations.
    await db.update(reminders).set({ status: 'sending' })
      .where(and(eq(reminders.id, reminder.id), eq(reminders.status, 'pending'))).run();

    try {
      await api.sendMessage({
        chat_id: reminder.tgId,
        text: '🔔 RxORA reminder: you have a scheduled reminder. Open RxORA to view its details.'
      });
      await db.update(reminders).set({
        status: 'sent',
        sentAt: now
      }).where(eq(reminders.id, reminder.id)).run();
      sent += 1;
    } catch (error) {
      console.error('Reminder delivery failed', { reminderId: reminder.id, type: error?.name || 'Error' });
      await db.update(reminders).set({ status: 'failed' })
        .where(eq(reminders.id, reminder.id)).run();
      failed += 1;
    }
  }

  return { checked: due.length, sent, failed };
}
