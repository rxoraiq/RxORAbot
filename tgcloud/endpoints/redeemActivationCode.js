import { db, EndpointError } from 'sdk';
import { and, eq } from 'sdk/db';
import { activationCodes, subscriptionPlans, subscriptions } from '../schema.js';
import { hashActivationCode } from '../lib/secure-codes.js';
import { addPlanDuration } from '../lib/subscriptions.js';
import { hasGranted } from '../lib/consent.js';

export default async function (input, ctx) {
  const tgId = Number(ctx.initData.user.id);
  if (!(await hasGranted(tgId, 'terms_ack')) || !(await hasGranted(tgId, 'privacy_ack'))) {
    throw new EndpointError('Accept the current Terms and Privacy Notice first.', { code: 'CONSENT_REQUIRED' });
  }

  let hash;
  try { hash = await hashActivationCode(input?.code); }
  catch { throw new EndpointError('Activation code is not valid.', { code: 'INVALID_CODE' }); }

  const record = await db.select().from(activationCodes)
    .where(eq(activationCodes.codeHash, hash)).get();

  const now = Math.floor(Date.now() / 1000);
  if (!record || record.status !== 'issued' || record.boundTelegramId !== tgId || record.expiresAt <= now) {
    throw new EndpointError('This code is invalid, expired, already used, or belongs to another account.', { code: 'CODE_NOT_REDEEMABLE' });
  }

  const plan = await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.slug, record.planSlug)).get();
  if (!plan || !Number.isInteger(plan.durationValue) || plan.durationValue < 1) {
    throw new EndpointError('The selected plan is unavailable. Contact support.', { code: 'PLAN_NOT_CONFIGURED' });
  }

  const claim = await db.update(activationCodes).set({
    status: 'redeemed',
    redeemedBy: tgId,
    redeemedAt: now
  }).where(and(
    eq(activationCodes.id, record.id),
    eq(activationCodes.status, 'issued'),
    eq(activationCodes.boundTelegramId, tgId)
  )).returning({ id: activationCodes.id }).run();

  if (!claim.length) {
    throw new EndpointError('This code has already been used.', { code: 'CODE_ALREADY_USED' });
  }

  const endsAt = addPlanDuration(now, plan.durationUnit, plan.durationValue);
  try {
    await db.insert(subscriptions).values({
      tgId,
      planSlug: plan.slug,
      status: 'active',
      source: 'activation_code',
      activationCodeId: record.id,
      startsAt: now,
      endsAt,
      autoRenew: false
    }).run();
  } catch (error) {
    // Restore the code if entitlement creation fails. The audit trail remains in application logs.
    await db.update(activationCodes).set({ status: 'issued', redeemedBy: null, redeemedAt: null })
      .where(eq(activationCodes.id, record.id)).run();
    throw new EndpointError('The activation could not be completed. Please retry or contact support.', { code: 'ACTIVATION_FAILED' });
  }

  return { ok: true, planSlug: plan.slug, startsAt: now, endsAt, autoRenew: false };
}
