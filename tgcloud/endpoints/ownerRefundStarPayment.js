import { api, db, EndpointError } from 'sdk';
import { eq } from 'sdk/db';
import { paymentTransactions, subscriptions } from '../schema.js';
import { isOwner } from '../lib/roles.js';

export default async function (input, ctx) {
  if (!isOwner(Number(ctx.initData.user.id))) throw new EndpointError('Owner access required.', { code: 'FORBIDDEN' });

  const transactionId = Number(input?.transactionId);
  if (!Number.isSafeInteger(transactionId) || transactionId <= 0) {
    throw new EndpointError('Choose a valid transaction.', { code: 'INVALID_TRANSACTION' });
  }

  const payment = await db.select().from(paymentTransactions)
    .where(eq(paymentTransactions.id, transactionId)).get();

  if (!payment || payment.status !== 'paid' || !payment.telegramChargeId) {
    throw new EndpointError('Only a successful, recorded Stars payment can be refunded.', { code: 'PAYMENT_NOT_REFUNDABLE' });
  }

  await api.refundStarPayment({
    user_id: payment.tgId,
    telegram_payment_charge_id: payment.telegramChargeId
  });

  await db.update(paymentTransactions).set({ status: 'refunded', entitlementApplied: false })
    .where(eq(paymentTransactions.id, payment.id)).run();

  const linkedEntitlement = await db.select().from(subscriptions)
    .where(eq(subscriptions.paymentTransactionId, payment.id)).get();
  if (linkedEntitlement) {
    if (linkedEntitlement.autoRenew && linkedEntitlement.telegramChargeId) {
      await api.editUserStarSubscription({
        user_id: payment.tgId,
        telegram_payment_charge_id: linkedEntitlement.telegramChargeId,
        is_canceled: true
      });
    }
    await db.update(subscriptions).set({ status: 'refunded', autoRenew: false })
      .where(eq(subscriptions.id, linkedEntitlement.id)).run();

    // Renewal entitlements are stored as independent paid periods. Refunding
    // one removes only that period; the original row remains the auto-renewal
    // control record until the user or Telegram cancels the subscription.
  }

  return { ok: true, transactionId, refunded: true };
}
