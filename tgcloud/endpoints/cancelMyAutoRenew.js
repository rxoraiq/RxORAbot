
import { api, db, EndpointError } from 'sdk';
import { and, desc, eq } from 'sdk/db';
import { subscriptions } from '../schema.js';

export default async function (_input, ctx) {
  const tgId = Number(ctx.initData.user.id);
  const now = Math.floor(Date.now() / 1000);
  const subscription = await db.select().from(subscriptions)
    .where(and(
      eq(subscriptions.tgId, tgId),
      eq(subscriptions.status, 'active'),
      eq(subscriptions.autoRenew, true)
    ))
    .orderBy(desc(subscriptions.createdAt))
    .limit(1)
    .get();

  if (!subscription || !subscription.telegramChargeId) {
    throw new EndpointError('No active auto-renewing subscription was found.', { code: 'NO_RENEWAL_TO_CANCEL' });
  }

  await api.editUserStarSubscription({
    user_id: tgId,
    telegram_payment_charge_id: subscription.telegramChargeId,
    is_canceled: true
  });

  await db.update(subscriptions).set({ autoRenew: false, updatedAt: now })
    .where(eq(subscriptions.id, subscription.id)).run();

  return {
    ok: true,
    endsAt: subscription.endsAt,
    message: 'Auto-renewal is cancelled. Premium remains active until the paid period ends.'
  };
}
