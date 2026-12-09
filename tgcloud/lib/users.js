import { db } from 'sdk';
import { eq } from 'sdk/db';
import { users } from '../schema.js';

export async function getOrCreateUser(tgUser) {
  const tgId = Number(tgUser?.id);
  if (!Number.isSafeInteger(tgId) || tgId <= 0) throw new Error('Invalid Telegram user');

  const firstName = [tgUser?.first_name, tgUser?.last_name]
    .map((value) => String(value || '').trim())
    .filter(Boolean)
    .join(' ')
    .slice(0, 160) || null;
  const username = String(tgUser?.username || '').trim().slice(0, 64) || null;
  const language = String(tgUser?.language_code || 'en').toLowerCase().startsWith('ar') ? 'ar' : 'en';
  let user = await db.select().from(users).where(eq(users.tgId, tgId)).get();

  if (!user) {
    try {
      await db.insert(users).values({
        tgId,
        username,
        firstName,
        language,
        timezone: 'UTC'
      }).run();
    } catch (error) {
      // A Mini App request and a bot update may create the same first-time
      // account concurrently. Re-read the unique Telegram ID before failing.
      user = await db.select().from(users).where(eq(users.tgId, tgId)).get();
      if (!user) throw error;
    }
    user = await db.select().from(users).where(eq(users.tgId, tgId)).get();
    return user;
  }

  // Keep the Telegram display metadata current without overwriting app-selected
  // language/time-zone preferences with Telegram's device language on each visit.
  if (user.username !== username || user.firstName !== firstName) {
    await db.update(users).set({
      username,
      firstName,
      updatedAt: Math.floor(Date.now() / 1000)
    }).where(eq(users.tgId, tgId)).run();
    user = await db.select().from(users).where(eq(users.tgId, tgId)).get();
  }

  return user;
}
