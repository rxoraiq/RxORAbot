import { db, EndpointError } from 'sdk';
import { and, eq } from 'sdk/db';
import { reminders } from '../schema.js';

export default async function (input, ctx) {
  const user = ctx?.initData?.user;
  const tgId = Number(user?.id);
  if (!Number.isSafeInteger(tgId) || tgId <= 0) {
    throw new EndpointError('A verified Telegram session is required.', { code: 'UNAUTHORIZED' });
  }

  const id = Number(input?.id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new EndpointError('Invalid reminder record.', { code: 'INVALID_REMINDER_ID' });
  }

  // Ownership and pending status are checked in the same conditional update.
  // Sending, sent, cancelled and delivery_unknown reminders cannot be cancelled.
  const result = await db.update(reminders)
    .set({ status: 'cancelled', sendingAt: 0 })
    .where(and(
      eq(reminders.id, id),
      eq(reminders.tgId, tgId),
      eq(reminders.status, 'pending')
    ))
    .run();

  if (!result?.rowsAffected) {
    throw new EndpointError('Reminder not found, not owned by this account, or no longer cancellable.', { code: 'REMINDER_NOT_CANCELLABLE' });
  }

  return { ok: true, id, status: 'cancelled' };
}
