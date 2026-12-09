
import { db, EndpointError } from 'sdk';
import { desc, eq, and, lt } from 'sdk/db';
import { subscriptions, subscriptionPlans, activationCodes, paymentTransactions } from '../schema.js';
import { isOwner } from '../lib/roles.js';
import { ensureDefaultPlans } from '../lib/subscriptions.js';

export default async function (_input, ctx) {
  if (!isOwner(Number(ctx.initData.user.id))) {
    throw new EndpointError('Owner access required.', { code: 'FORBIDDEN' });
  }
  await ensureDefaultPlans();
  const now = Math.floor(Date.now() / 1000);

  await db.update(activationCodes).set({ status: 'expired' })
    .where(and(eq(activationCodes.status, 'issued'), lt(activationCodes.expiresAt, now))).run();

  const [subs, plans, codes, payments] = await Promise.all([
    db.select().from(subscriptions).orderBy(desc(subscriptions.createdAt)).limit(100).all(),
    db.select().from(subscriptionPlans).orderBy(subscriptionPlans.sortOrder).all(),
    db.select().from(activationCodes).orderBy(desc(activationCodes.createdAt)).limit(100).all(),
    db.select().from(paymentTransactions).orderBy(desc(paymentTransactions.createdAt)).limit(100).all()
  ]);

  return {
    subscriptions: subs.map((x) => ({
      id: x.id, tgId: x.tgId, planSlug: x.planSlug, status: x.status,
      source: x.source, startsAt: x.startsAt, endsAt: x.endsAt, autoRenew: Boolean(x.autoRenew),
      telegramChargeId: x.telegramChargeId
    })),
    plans: plans.map((x) => ({
      slug: x.slug, nameEn: x.nameEn, nameAr: x.nameAr, durationUnit: x.durationUnit,
      durationValue: x.durationValue, priceStars: x.priceStars, active: Boolean(x.active),
      allowRecurring: Boolean(x.allowRecurring), sortOrder: x.sortOrder
    })),
    activationCodes: codes.map((x) => ({
      id: x.id, planSlug: x.planSlug, boundTelegramId: x.boundTelegramId,
      purpose: x.purpose, status: x.status, expiresAt: x.expiresAt,
      redeemedAt: x.redeemedAt, createdAt: x.createdAt
    })),
    payments: payments.map((x) => ({
      id: x.id, tgId: x.tgId, planSlug: x.planSlug, amountStars: x.amountStars,
      currency: x.currency, status: x.status, recurring: Boolean(x.recurring),
      telegramChargeId: x.telegramChargeId, createdAt: x.createdAt
    }))
  };
}
