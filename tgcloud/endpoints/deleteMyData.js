import { api, db, EndpointError } from 'sdk';
import { and, eq } from 'sdk/db';
import {
  users, consents, prescriptions, reminders, auditEvents,
  subscriptions, activationCodes, paymentTransactions
} from '../schema.js';

export default async function (_input, ctx) {
  const tgId = Number(ctx.initData.user.id);
  const now = Math.floor(Date.now() / 1000);

  // Cancel every Telegram Stars recurring subscription before unlinking its
  // charge identifier. If Telegram rejects cancellation, stop deletion so the
  // user is not left with a renewal they can no longer manage from RxORA.
  const renewalControls = await db.select().from(subscriptions).where(and(
    eq(subscriptions.tgId, tgId),
    eq(subscriptions.status, 'active'),
    eq(subscriptions.autoRenew, true)
  )).all();
  for (const subscription of renewalControls) {
    if (!subscription.telegramChargeId) {
      throw new EndpointError('A recurring subscription could not be safely identified. Contact support before deleting account data.', {
        code: 'RENEWAL_CONTROL_MISSING'
      });
    }
    try {
      await api.editUserStarSubscription({
        user_id: tgId,
        telegram_payment_charge_id: subscription.telegramChargeId,
        is_canceled: true
      });
    } catch (error) {
      throw new EndpointError('Telegram could not cancel the recurring subscription. Your data has not been deleted; contact support.', {
        code: 'RENEWAL_CANCEL_FAILED'
      });
    }
  }

  await db.delete(reminders).where(eq(reminders.tgId, tgId)).run();
  await db.delete(prescriptions).where(eq(prescriptions.tgId, tgId)).run();
  await db.delete(consents).where(eq(consents.tgId, tgId)).run();

  // Retain minimum payment evidence where legally required, but remove the Telegram account link.
  await db.update(paymentTransactions).set({ tgId: null, updatedAt: now })
    .where(eq(paymentTransactions.tgId, tgId)).run();
  await db.update(subscriptions).set({ tgId: null, status: 'deleted', autoRenew: false, updatedAt: now })
    .where(eq(subscriptions.tgId, tgId)).run();
  await db.update(activationCodes).set({ boundTelegramId: 0, redeemedBy: null })
    .where(eq(activationCodes.boundTelegramId, tgId)).run();

  await db.delete(auditEvents).where(eq(auditEvents.tgId, tgId)).run();
  await db.delete(users).where(eq(users.tgId, tgId)).run();

  return {
    ok: true,
    message: 'Personal application data was deleted or de-linked from this Telegram account. Any recurring Stars subscription was canceled first.',
    retained: 'Minimum payment evidence may remain for accounting, fraud prevention, refunds and legal disputes. It is no longer linked to the Telegram ID by this application endpoint.',
    notDeleted: 'Telegram chat history, Telegram-held files and third-party processor records require separate controls and are outside this database transaction.'
  };
}
