import { db, EndpointError } from 'sdk';
import { users, consents, prescriptions, reminders } from '../schema.js';
import { isOwner } from '../lib/roles.js';

export default async function (_input, ctx) {
  const tgId = Number(ctx.initData.user.id);
  if (!isOwner(tgId)) {
    throw new EndpointError('This endpoint is restricted to the bot owner.', { code: 'FORBIDDEN' });
  }

  const [userCount, consentCount, prescriptionCount, reminderCount] = await Promise.all([
    db.$count(users),
    db.$count(consents),
    db.$count(prescriptions),
    db.$count(reminders)
  ]);

  return {
    users: userCount,
    consentRecords: consentCount,
    prescriptionRecords: prescriptionCount,
    reminderRecords: reminderCount
  };
}
