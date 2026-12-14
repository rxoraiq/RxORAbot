import { api, db } from 'sdk';
import { and, eq, lte } from 'sdk/db';
import { reminders } from '../schema.js';
import { dispatchDueReminders } from '../lib/reminder-dispatcher.js';

export default async function () {
  return dispatchDueReminders({
    api,
    db,
    reminders,
    and,
    eq,
    lte
  });
}
