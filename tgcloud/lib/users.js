import { db } from 'sdk';
import { eq } from 'sdk/db';
import { users } from '../schema.js';

export async function getOrCreateUser(tgUser) {
  const tgId = Number(tgUser?.id);
  if (!Number.isSafeInteger(tgId) || tgId <= 0) throw new Error('Invalid Telegram user');
  let user = await db.select().from(users).where(eq(users.tgId, tgId)).get();
  const language = String(tgUser.language_code || 'en').toLowerCase().startsWith('ar') ? 'ar' : 'en';

  if (!user) {
    await db.insert(users).values({
      tgId,
      username: tgUser.username || null,
      firstName: tgUser.first_name || null,
      language,
      timezone: 'UTC'
    }).run();
    user = await db.select().from(users).where(eq(users.tgId, tgId)).get();
  }
  return user;
}
