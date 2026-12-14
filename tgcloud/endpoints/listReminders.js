import { db, EndpointError } from 'sdk';
import { eq, desc } from 'sdk/db';
import { reminders } from '../schema.js';

export default async function (_input, ctx) {
  const user = ctx?.initData?.user;
  const tgId = Number(user?.id);
  if (!Number.isSafeInteger(tgId) || tgId <= 0) {
    throw new EndpointError('A verified Telegram session is required.', { code: 'UNAUTHORIZED' });
  }

  return await db.select({
    id: reminders.id,
    label: reminders.label,
    dueAt: reminders.dueAt,
    timezone: reminders.timezone,
    status: reminders.status
  }).from(reminders)
    .where(eq(reminders.tgId, tgId))
    .orderBy(desc(reminders.dueAt))
    .limit(50)
    .all();
}
