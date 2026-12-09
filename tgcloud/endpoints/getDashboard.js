import { db } from 'sdk';
import { desc, eq } from 'sdk/db';
import { reminders, prescriptions } from '../schema.js';

export default async function (_input, ctx) {
  const tgId = Number(ctx.initData.user.id);
  const recentReminders = await db.select({
    id: reminders.id,
    label: reminders.label,
    dueAt: reminders.dueAt,
    timezone: reminders.timezone,
    status: reminders.status
  }).from(reminders).where(eq(reminders.tgId, tgId)).orderBy(desc(reminders.dueAt)).limit(10).all();

  const recentPrescriptions = await db.select({
    id: prescriptions.id,
    status: prescriptions.status,
    createdAt: prescriptions.createdAt
  }).from(prescriptions).where(eq(prescriptions.tgId, tgId)).orderBy(desc(prescriptions.createdAt)).limit(5).all();

  return { reminders: recentReminders, prescriptions: recentPrescriptions };
}
