import { db, EndpointError } from 'sdk';
import { reminders } from '../schema.js';
import { hasGranted } from '../lib/consent.js';

export default async function (input, ctx) {
  const tgId = Number(ctx.initData.user.id);
  if (!(await hasGranted(tgId, 'privacy_ack'))) {
    throw new EndpointError('Please acknowledge the privacy notice first.', { code: 'PRIVACY_ACK_REQUIRED' });
  }
  if (!(await hasGranted(tgId, 'health_data_processing'))) {
    throw new EndpointError('Explicit health-data processing consent is required for medication reminders.', { code: 'HEALTH_DATA_CONSENT_REQUIRED' });
  }

  const label = String(input?.label || '').trim();
  const dueAt = Number(input?.dueAt);
  const timezone = String(input?.timezone || 'UTC');

  if (!label || label.length > 120) {
    throw new EndpointError('Enter a reminder label (maximum 120 characters).', { code: 'INVALID_LABEL' });
  }
  if (!Number.isSafeInteger(dueAt) || dueAt <= Math.floor(Date.now() / 1000)) {
    throw new EndpointError('Choose a future date and time.', { code: 'INVALID_TIME' });
  }
  if (dueAt > Math.floor(Date.now() / 1000) + 90 * 86400) {
    throw new EndpointError('Reminders can currently be scheduled up to 90 days ahead.', { code: 'TIME_TOO_FAR' });
  }

  const inserted = await db.insert(reminders).values({
    tgId, label, dueAt, timezone, status: 'pending'
  }).returning().run();

  return { ok: true, reminderId: inserted?.[0]?.id ?? null };
}
