import { db, EndpointError } from 'sdk';
import { eq } from 'sdk/db';
import { subscriptionPlans } from '../schema.js';
import { isOwner } from '../lib/roles.js';
import { ensureDefaultPlans } from '../lib/subscriptions.js';

export default async function (input, ctx) {
  const ownerId = Number(ctx.initData.user.id);
  if (!isOwner(ownerId)) throw new EndpointError('Owner access required.', { code: 'FORBIDDEN' });
  await ensureDefaultPlans();

  const slug = String(input?.slug || '');
  const durationUnit = String(input?.durationUnit || '');
  const durationValue = Number(input?.durationValue);
  const priceStars = input?.priceStars === null || input?.priceStars === '' ? null : Number(input.priceStars);
  const active = input?.active === true;
  const allowRecurring = input?.allowRecurring === true;

  if (!/^[a-z][a-z0-9_]{1,31}$/.test(slug)) throw new EndpointError('Invalid plan code.', { code: 'INVALID_PLAN' });
  if (!['month', 'day'].includes(durationUnit) || !Number.isInteger(durationValue) || durationValue < 1 || durationValue > 1200) {
    throw new EndpointError('Duration must be between 1 and 1200 months/days.', { code: 'INVALID_DURATION' });
  }
  if (priceStars !== null && (!Number.isInteger(priceStars) || priceStars < 1 || priceStars > 10000)) {
    throw new EndpointError('For this release, Stars price must be an integer from 1 to 10000.', { code: 'INVALID_PRICE' });
  }
  if (allowRecurring && !(durationUnit === 'month' && durationValue === 1)) {
    throw new EndpointError('Telegram recurring Stars subscriptions are currently monthly only.', { code: 'RECURRING_PERIOD_NOT_SUPPORTED' });
  }
  if (active && priceStars === null) throw new EndpointError('Set a Stars price before activating a plan.', { code: 'PRICE_REQUIRED' });

  const existing = await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.slug, slug)).get();
  const values = {
    nameEn: String(input?.nameEn || slug).slice(0, 50),
    nameAr: String(input?.nameAr || slug).slice(0, 50),
    descriptionEn: String(input?.descriptionEn || '').slice(0, 255),
    descriptionAr: String(input?.descriptionAr || '').slice(0, 255),
    durationUnit,
    durationValue,
    priceStars,
    active,
    allowRecurring,
    sortOrder: Number.isInteger(input?.sortOrder) ? input.sortOrder : 100,
    updatedAt: Math.floor(Date.now() / 1000)
  };

  if (existing) {
    await db.update(subscriptionPlans).set(values).where(eq(subscriptionPlans.slug, slug)).run();
  } else {
    await db.insert(subscriptionPlans).values({ slug, ...values }).run();
  }
  return { ok: true, slug, ...values };
}
