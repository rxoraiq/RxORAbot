import { db } from 'sdk';
import { eq } from 'sdk/db';
import { users } from '../schema.js';
import { getOrCreateUser } from '../lib/users.js';
import { POLICY_VERSION, hasGranted } from '../lib/consent.js';
import { isOwner, publicBotConfig } from '../lib/roles.js';

export default async function (_input, ctx) {
  const tgUser = ctx.initData.user; // verified by Telegram Serverless before this endpoint runs
  await getOrCreateUser(tgUser);
  const currentUser = await db.select().from(users).where(eq(users.tgId, Number(tgUser.id))).get();
  const publicConfig = publicBotConfig();

  return {
    telegramId: Number(tgUser.id),
    firstName: currentUser?.firstName || '',
    username: currentUser?.username || '',
    language: currentUser?.language || 'en',
    timezone: currentUser?.timezone || 'UTC',
    policyVersion: POLICY_VERSION,
    privacyAcknowledged: await hasGranted(tgUser.id, 'privacy_ack'),
    healthProcessingGranted: await hasGranted(tgUser.id, 'health_data_processing'),
    isOwner: isOwner(tgUser.id),
    ...publicConfig
  };
}
