
import { db, EndpointError } from 'sdk';
import { eq } from 'sdk/db';
import { users } from '../schema.js';
import { getOrCreateUser } from '../lib/users.js';
import { POLICY_VERSION, hasGranted } from '../lib/consent.js';
import { isOwner, publicBotConfig } from '../lib/roles.js';
import { getActiveSubscription } from '../lib/subscriptions.js';
import { getPremiumEmojiId } from '../lib/premium-emoji.js';

export default async function (_input, ctx) {
  const tgUser = ctx?.initData?.user;
  if (!tgUser?.id) throw new EndpointError('A verified Telegram session is required.', { code: 'UNAUTHORIZED' });
  await getOrCreateUser(tgUser);
  const user = await db.select().from(users).where(eq(users.tgId, Number(tgUser.id))).get();
  const config = publicBotConfig();
  const subscription = await getActiveSubscription(tgUser.id);
  const premiumEmoji = config.botOwnerHasPremium ? await getPremiumEmojiId('app') : null;

  return {
    telegramId: Number(tgUser.id),
    firstName: user?.firstName || '',
    photoUrl: typeof tgUser.photo_url === 'string' && tgUser.photo_url.startsWith('https://') ? tgUser.photo_url : null,
    username: user?.username || '',
    language: user?.language || 'en',
    timezone: user?.timezone || 'UTC',
    policyVersion: POLICY_VERSION,
    privacyAcknowledged: await hasGranted(tgUser.id, 'privacy_ack'),
    termsAcknowledged: await hasGranted(tgUser.id, 'terms_ack'),
    healthProcessingGranted: await hasGranted(tgUser.id, 'health_data_processing'),
    isOwner: isOwner(tgUser.id),
    botOwnerHasPremium: config.botOwnerHasPremium,
    premiumEmojiId: premiumEmoji?.id || null,
    premiumEmojiFallback: premiumEmoji?.fallback || null,
    subscription: subscription ? {
      planSlug: subscription.planSlug,
      endsAt: subscription.endsAt,
      status: subscription.status,
      autoRenew: Boolean(subscription.autoRenew)
    } : null,
    ...config
  };
}
