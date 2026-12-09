import { api, db, EndpointError } from 'sdk';
import { and, eq } from 'sdk/db';
import { subscriptionPlans, paymentTransactions, subscriptions } from '../schema.js';
import { hasGranted } from '../lib/consent.js';
import { ensureDefaultPlans } from '../lib/subscriptions.js';
import { generateActivationCode } from '../lib/secure-codes.js';

export default async function (input, ctx) {
  const tgId = Number(ctx.initData.user.id);
  if (!(await hasGranted(tgId, 'terms_ack')) || !(await hasGranted(tgId, 'privacy_ack'))) {
    throw new EndpointError('Accept the current Terms and Privacy Notice before purchasing.', { code: 'CONSENT_REQUIRED' });
  }

  await ensureDefaultPlans();
  const slug = String(input?.planSlug || '');
  const plan = await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.slug, slug)).get();
  if (!plan || !plan.active || !Number.isInteger(plan.priceStars) || plan.priceStars < 1 || plan.priceStars > 10000 || plan.durationValue < 1) {
    throw new EndpointError('This plan is not available for purchase yet.', { code: 'PLAN_UNAVAILABLE' });
  }

  const autoRenew = input?.autoRenew === true;
  if (autoRenew && !(plan.allowRecurring && plan.durationUnit === 'month' && plan.durationValue === 1)) {
    throw new EndpointError('Automatic renewal is available for the monthly plan only.', { code: 'RENEWAL_NOT_SUPPORTED' });
  }

  const now = Math.floor(Date.now() / 1000);
  if (autoRenew) {
    const existingRenewal = await db.select().from(subscriptions).where(and(
      eq(subscriptions.tgId, tgId),
      eq(subscriptions.planSlug, plan.slug),
      eq(subscriptions.status, 'active'),
      eq(subscriptions.autoRenew, true)
    )).get();
    if (existingRenewal) {
      throw new EndpointError('An active monthly auto-renewing subscription already exists for this plan.', { code: 'RENEWAL_ALREADY_ACTIVE' });
    }
  }

  const payload = `rxora_${generateActivationCode().replace(/-/g, '').toLowerCase()}`;
  await db.insert(paymentTransactions).values({
    tgId,
    invoicePayload: payload,
    planSlug: plan.slug,
    amountStars: plan.priceStars,
    currency: 'XTR',
    status: 'pending',
    recurring: autoRenew,
    subscriptionPeriod: autoRenew ? 2592000 : null,
    expiresAt: now + 1800
  }).run();

  try {
    const invoiceUrl = await api.createInvoiceLink({
      title: `RxORA ${plan.nameEn}`.slice(0, 32),
      description: `RxORA Premium access — ${plan.durationValue} ${plan.durationUnit}${plan.durationValue > 1 ? 's' : ''}.`,
      payload,
      currency: 'XTR',
      prices: [{ label: `RxORA ${plan.nameEn}`.slice(0, 32), amount: plan.priceStars }],
      ...(autoRenew ? { subscription_period: 2592000 } : {})
    });
    return { invoiceUrl, planSlug: plan.slug, amountStars: plan.priceStars, currency: 'XTR', autoRenew };
  } catch (error) {
    await db.update(paymentTransactions).set({ status: 'failed' })
      .where(eq(paymentTransactions.invoicePayload, payload)).run();
    throw new EndpointError('Telegram could not create the invoice. Please try again or contact support.', { code: 'INVOICE_CREATION_FAILED' });
  }
}
