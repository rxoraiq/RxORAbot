
import { db } from 'sdk';
import { and, eq } from 'sdk/db';
import { paymentTransactions, subscriptions, auditEvents } from '../schema.js';

export default async function (update) {
  const userId = Number(update.user?.id);
  const payload = String(update.invoice_payload || '');
  const state = String(update.state || '');
  if (!userId || !payload || !['active', 'canceled', 'failed'].includes(state)) return;

  const original = await db.select().from(paymentTransactions)
    .where(and(eq(paymentTransactions.invoicePayload, payload), eq(paymentTransactions.tgId, userId)))
    .get();
  if (!original) return;

  const nextAutoRenew = state === 'active';

  await db.update(subscriptions)
    .set({
      autoRenew: nextAutoRenew,
      updatedAt: Math.floor(Date.now() / 1000)
    })
    .where(and(
      eq(subscriptions.tgId, userId),
      eq(subscriptions.paymentTransactionId, original.id),
      eq(subscriptions.source, 'telegram_stars')
    )).run();

  await db.insert(auditEvents).values({
    tgId: userId,
    eventType: 'star_subscription_' + state,
    outcome: 'received'
  }).run();
}
