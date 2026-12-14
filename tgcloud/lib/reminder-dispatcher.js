import { claimPendingReminder } from './reminder-delivery.js';

export async function dispatchDueReminders({
  api, db, reminders, and, eq, lte,
  now = Math.floor(Date.now() / 1000)
}) {
  const due = await db.select().from(reminders)
    .where(and(eq(reminders.status, 'pending'), lte(reminders.dueAt, now)))
    .limit(20)
    .all();

  let sent = 0;
  let failed = 0;

  for (const reminder of due) {
    const claimed = await claimPendingReminder(
      { db, reminders, and, eq },
      reminder.id
    );

    if (!claimed) continue;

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
      console.error('Reminder delivery failed', {
        reminderId: reminder.id,
        type: error?.name || 'Error'
      });

      await db.update(reminders).set({ status: 'failed' })
        .where(eq(reminders.id, reminder.id)).run();

      failed += 1;
    }
  }

  return { checked: due.length, sent, failed };
}
