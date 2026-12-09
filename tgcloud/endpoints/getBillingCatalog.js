
import { db } from 'sdk';
import { eq } from 'sdk/db';
import { subscriptionPlans } from '../schema.js';
import { ensureDefaultPlans, getActiveSubscription } from '../lib/subscriptions.js';
import { isOwner } from '../lib/roles.js';

export default async function (_input, ctx) {
  const tgId = Number(ctx.initData.user.id);
  await ensureDefaultPlans();
  const [plans, current] = await Promise.all([
    db.select().from(subscriptionPlans).orderBy(subscriptionPlans.sortOrder).all(),
    getActiveSubscription(tgId)
  ]);

  return {
    plans: plans.map((plan) => ({
      slug: plan.slug,
      nameEn: plan.nameEn,
      nameAr: plan.nameAr,
      descriptionEn: plan.descriptionEn,
      descriptionAr: plan.descriptionAr,
      durationUnit: plan.durationUnit,
      durationValue: plan.durationValue,
      priceStars: plan.priceStars,
      active: Boolean(plan.active),
      allowRecurring: Boolean(plan.allowRecurring),
      configured: Number.isInteger(plan.priceStars) && plan.priceStars > 0 && plan.durationValue > 0
    })),
    subscription: current ? {
      planSlug: current.planSlug,
      status: current.status,
      startsAt: current.startsAt,
      endsAt: current.endsAt,
      autoRenew: Boolean(current.autoRenew),
      source: current.source
    } : null,
    isOwner: isOwner(tgId),
    pricesPending: !plans.some((p) => p.active && Number.isInteger(p.priceStars) && p.priceStars > 0)
  };
}
