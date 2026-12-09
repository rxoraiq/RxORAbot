import { db, EndpointError } from 'sdk';
import { and, eq, gt } from 'sdk/db';
import {
  users, consents, prescriptions, reminders, subscriptionPlans,
  subscriptions, activationCodes, paymentTransactions, premiumEmojiAssets
} from '../schema.js';
import { isOwner } from '../lib/roles.js';
import { ensureDefaultPlans } from '../lib/subscriptions.js';

export default async function (_input, ctx) {
  const ownerId = Number(ctx.initData.user.id);
  if (!isOwner(ownerId)) throw new EndpointError('This endpoint is restricted to the bot owner.', { code: 'FORBIDDEN' });
  await ensureDefaultPlans();
  const now = Math.floor(Date.now() / 1000);

  const [
    userCount, consentCount, prescriptionCount, reminderCount, planCount,
    activeSubscriptions, pendingCodes, paidTransactions, emojiCount
  ] = await Promise.all([
    db.$count(users),
    db.$count(consents),
    db.$count(prescriptions),
    db.$count(reminders),
    db.$count(subscriptionPlans),
    db.$count(subscriptions, and(eq(subscriptions.status, 'active'), gt(subscriptions.endsAt, now))),
    db.$count(activationCodes, eq(activationCodes.status, 'issued')),
    db.$count(paymentTransactions, eq(paymentTransactions.status, 'paid')),
    db.$count(premiumEmojiAssets)
  ]);

  return {
    users: userCount,
    consentRecords: consentCount,
    prescriptionRecords: prescriptionCount,
    reminderRecords: reminderCount,
    plans: planCount,
    activeSubscriptions,
    issuedActivationCodes: pendingCodes,
    paidTransactions,
    premiumEmojiAssets: emojiCount
  };
}
