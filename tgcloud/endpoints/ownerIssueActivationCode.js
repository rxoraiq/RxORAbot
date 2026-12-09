import { db, EndpointError } from 'sdk';
import { eq } from 'sdk/db';
import { activationCodes, subscriptionPlans } from '../schema.js';
import { isOwner } from '../lib/roles.js';
import { ensureDefaultPlans } from '../lib/subscriptions.js';
import { generateActivationCode, hashActivationCode } from '../lib/secure-codes.js';

const PURPOSES = new Set(['complimentary', 'beta_access', 'goodwill', 'service_recovery', 'internal_test']);

export default async function (input, ctx) {
  const ownerId = Number(ctx.initData.user.id);
  if (!isOwner(ownerId)) throw new EndpointError('Owner access required.', { code: 'FORBIDDEN' });
  await ensureDefaultPlans();

  const boundTelegramId = Number(input?.boundTelegramId);
  const planSlug = String(input?.planSlug || '');
  const purpose = String(input?.purpose || 'complimentary');
  const validHours = Number(input?.validHours || 168);
  const note = String(input?.note || '').trim().slice(0, 240);

  if (!Number.isSafeInteger(boundTelegramId) || boundTelegramId <= 0) {
    throw new EndpointError('A valid Telegram ID is required. Codes are bound to one account.', { code: 'TARGET_USER_REQUIRED' });
  }
  if (!PURPOSES.has(purpose)) throw new EndpointError('Invalid grant purpose.', { code: 'INVALID_PURPOSE' });
  if (!Number.isInteger(validHours) || validHours < 1 || validHours > 8760) {
    throw new EndpointError('Code expiry must be between 1 hour and 365 days.', { code: 'INVALID_EXPIRY' });
  }

  const plan = await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.slug, planSlug)).get();
  if (!plan || !Number.isInteger(plan.durationValue) || plan.durationValue < 1) {
    throw new EndpointError('Configure this plan duration before issuing a code.', { code: 'PLAN_NOT_CONFIGURED' });
  }

  const code = generateActivationCode();
  const codeHash = await hashActivationCode(code);
  const expiresAt = Math.floor(Date.now() / 1000) + validHours * 3600;

  await db.insert(activationCodes).values({
    codeHash, planSlug, boundTelegramId, issuedBy: ownerId,
    purpose, note, status: 'issued', expiresAt
  }).run();

  // The plaintext code is returned once and is never stored in the database.
  return { ok: true, code, planSlug, boundTelegramId, expiresAt, singleUse: true };
}
