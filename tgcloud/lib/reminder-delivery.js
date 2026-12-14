export async function claimPendingReminder(
  { db, reminders, and, eq },
  reminderId,
  now = Math.floor(Date.now() / 1000)
) {
  const claimed = await db.update(reminders)
    .set({
      status: 'sending',
      sendingAt: now
    })
    .where(and(
      eq(reminders.id, reminderId),
      eq(reminders.status, 'pending')
    ))
    .returning({ id: reminders.id })
    .run();

  return Array.isArray(claimed) &&
    claimed.some((row) => row?.id === reminderId);
}
