import { db, EndpointError } from 'sdk';
import { reminders } from '../schema.js';
import { hasGranted } from '../lib/consent.js';
import { validateReminderInput } from '../lib/reminder-validation.js';

export default async function (input, ctx) {
  const user = ctx?.initData?.user;
  const tgId = Number(user?.id);
  if (!Number.isSafeInteger(tgId) || tgId <= 0) {
    throw new EndpointError('A verified Telegram session is required.', { code: 'UNAUTHORIZED' });
  }
  if (!(await hasGranted(tgId, 'privacy_ack'))) {
    throw new EndpointError('Please acknowledge the privacy notice first.', { code: 'PRIVACY_ACK_REQUIRED' });
  }
  if (!(await hasGranted(tgId, 'health_data_processing'))) {
    throw new EndpointError('Explicit health-data processing consent is required for medication reminders.', { code: 'HEALTH_DATA_CONSENT_REQUIRED' });
  }

  const validation = validateReminderInput(input);
  if (!validation.ok) {
    const messages = {
      INVALID_LABEL: 'Enter a reminder label without control characters (maximum 120 characters).',
      INVALID_TIME: 'Choose a valid future date and time.',
      TIME_TOO_FAR: 'Reminders can currently be scheduled up to 90 days ahead.',
      INVALID_TIMEZONE: 'Choose a valid IANA time zone.'
    };
    throw new EndpointError(messages[validation.code], { code: validation.code });
  }

  const inserted = await db.insert(reminders).values({
    tgId,
    ...validation.value,
    status: 'pending'
  }).returning({ id: reminders.id }).run();

  const reminderId = inserted?.[0]?.id;
  if (!Number.isSafeInteger(Number(reminderId)) || Number(reminderId) <= 0) {
    throw new EndpointError('The reminder could not be confirmed as saved. Refresh the list before trying again.', { code: 'REMINDER_SAVE_UNCONFIRMED' });
  }
  return { ok: true, reminderId: Number(reminderId) };
}
