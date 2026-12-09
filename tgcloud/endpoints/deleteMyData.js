import { db } from 'sdk';
import { eq } from 'sdk/db';
import { users, consents, prescriptions, reminders, auditEvents } from '../schema.js';

export default async function (_input, ctx) {
  const tgId = Number(ctx.initData.user.id);

  // The platform's SQLite schema DSL has no foreign keys; delete each user's rows explicitly.
  await db.delete(reminders).where(eq(reminders.tgId, tgId)).run();
  await db.delete(prescriptions).where(eq(prescriptions.tgId, tgId)).run();
  await db.delete(consents).where(eq(consents.tgId, tgId)).run();
  await db.delete(auditEvents).where(eq(auditEvents.tgId, tgId)).run();
  await db.delete(users).where(eq(users.tgId, tgId)).run();

  return {
    ok: true,
    message: 'RxORA application records for this Telegram account were deleted.',
    note: 'This does not delete messages or files already held by Telegram, and does not cover future external storage until configured.'
  };
}
