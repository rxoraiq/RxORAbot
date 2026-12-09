import { db } from 'sdk';
import { and, desc, eq, gt } from 'sdk/db';
import { subscriptionPlans, subscriptions } from '../schema.js';

export const DEFAULT_PLANS = [
  {
    slug: 'monthly', nameEn: 'Monthly', nameAr: 'شهري',
    descriptionEn: 'One calendar month of RxORA Premium.',
    descriptionAr: 'اشتراك لمدة شهر تقويمي واحد.',
    durationUnit: 'month', durationValue: 1, priceStars: null, active: false,
    allowRecurring: false, sortOrder: 10
  },
  {
    slug: 'half_year', nameEn: 'Half-year', nameAr: 'نصف سنوي',
    descriptionEn: 'Six calendar months of RxORA Premium.',
    descriptionAr: 'اشتراك لمدة ستة أشهر تقويمية.',
    durationUnit: 'month', durationValue: 6, priceStars: null, active: false,
    allowRecurring: false, sortOrder: 20
  },
  {
    slug: 'annual', nameEn: 'Annual', nameAr: 'سنوي',
    descriptionEn: 'Twelve calendar months of RxORA Premium.',
    descriptionAr: 'اشتراك لمدة اثني عشر شهراً تقويمياً.',
    durationUnit: 'month', durationValue: 12, priceStars: null, active: false,
    allowRecurring: false, sortOrder: 30
  },
  {
    slug: 'custom', nameEn: 'Custom duration', nameAr: 'مدة مخصصة',
    descriptionEn: 'A duration configured by the RxORA owner.',
    descriptionAr: 'مدة يحددها مالك RxORA.',
    durationUnit: 'day', durationValue: 0, priceStars: null, active: false,
    allowRecurring: false, sortOrder: 40
  }
];

export async function ensureDefaultPlans() {
  const existing = await db.select().from(subscriptionPlans).all();
  const slugs = new Set(existing.map((x) => x.slug));
  for (const plan of DEFAULT_PLANS) {
    if (!slugs.has(plan.slug)) {
      try {
        await db.insert(subscriptionPlans).values(plan).run();
      } catch (error) {
        // A concurrent first request may have inserted the same unique slug.
        const check = await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.slug, plan.slug)).get();
        if (!check) throw error;
      }
    }
  }
  return await db.select().from(subscriptionPlans).orderBy(subscriptionPlans.sortOrder).all();
}

export function addPlanDuration(startUnix, durationUnit, durationValue) {
  const start = new Date(Number(startUnix) * 1000);
  if (!Number.isFinite(start.getTime())) throw new Error('Invalid subscription start date');
  const value = Number(durationValue);
  if (!Number.isInteger(value) || value < 1) throw new Error('Invalid plan duration');

  if (durationUnit === 'day') {
    start.setTime(start.getTime() + value * 86400 * 1000);
    return Math.floor(start.getTime() / 1000);
  }
  if (durationUnit !== 'month') throw new Error('Unsupported duration unit');

  const day = start.getUTCDate();
  start.setUTCDate(1);
  start.setUTCMonth(start.getUTCMonth() + value);
  const targetYear = start.getUTCFullYear();
  const targetMonth = start.getUTCMonth();
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  start.setUTCDate(Math.min(day, lastDay));
  return Math.floor(start.getTime() / 1000);
}

export async function getActiveSubscription(tgId) {
  const now = Math.floor(Date.now() / 1000);
  const [current, renewalControl] = await Promise.all([
    db.select().from(subscriptions)
      .where(and(
        eq(subscriptions.tgId, Number(tgId)),
        eq(subscriptions.status, 'active'),
        gt(subscriptions.endsAt, now)
      ))
      .orderBy(desc(subscriptions.endsAt))
      .limit(1)
      .get(),
    // The original charge row controls auto-renewal. Its original paid-through
    // end date may be earlier than a later renewal entitlement, so do not filter
    // the control row by endsAt when determining whether renewal is enabled.
    db.select().from(subscriptions)
      .where(and(
        eq(subscriptions.tgId, Number(tgId)),
        eq(subscriptions.status, 'active'),
        eq(subscriptions.autoRenew, true)
      ))
      .orderBy(desc(subscriptions.createdAt))
      .limit(1)
      .get()
  ]);
  if (!current) return null;
  return { ...current, autoRenew: Boolean(renewalControl) };
}
