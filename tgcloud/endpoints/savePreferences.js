import { db, EndpointError } from 'sdk';
import { eq } from 'sdk/db';
import { users } from '../schema.js';
import { getOrCreateUser } from '../lib/users.js';

const ALLOWED_LANGUAGES = new Set(['ar', 'en']);

function isValidTimeZone(value) {
  if (typeof value !== 'string' || value.length < 1 || value.length > 80) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export default async function (input, ctx) {
  // The account identity comes only from Telegram Serverless's verified initData.
  const telegramUser = ctx?.initData?.user;
  const tgId = Number(telegramUser?.id);
  if (!Number.isSafeInteger(tgId) || tgId <= 0) {
    throw new EndpointError('Invalid Telegram session.', { code: 'UNAUTHORIZED' });
  }
  await getOrCreateUser(telegramUser);

  const updates = {};
  if (input?.language !== undefined) {
    const language = String(input.language);
    if (!ALLOWED_LANGUAGES.has(language)) {
      throw new EndpointError('Unsupported language.', { code: 'INVALID_LANGUAGE' });
    }
    updates.language = language;
  }

  if (input?.timezone !== undefined) {
    const timezone = String(input.timezone);
    if (!isValidTimeZone(timezone)) {
      throw new EndpointError('Invalid time zone identifier.', { code: 'INVALID_TIMEZONE' });
    }
    updates.timezone = timezone;
  }

  if (Object.keys(updates).length === 0) {
    throw new EndpointError('No supported preferences were provided.', { code: 'NO_PREFERENCES' });
  }

  updates.updatedAt = Math.floor(Date.now() / 1000);
  await db.update(users).set(updates).where(eq(users.tgId, tgId)).run();

  const saved = await db.select({ language: users.language, timezone: users.timezone })
    .from(users).where(eq(users.tgId, tgId)).get();
  if (!saved) throw new EndpointError('The account preferences could not be saved.', { code: 'PREFERENCES_NOT_SAVED' });

  return { ok: true, ...saved };
}
