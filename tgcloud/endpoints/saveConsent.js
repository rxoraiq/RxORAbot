import { db, EndpointError } from 'sdk';
import { and, eq } from 'sdk/db';
import { consents, reminders } from '../schema.js';
import { POLICY_VERSION } from '../lib/consent.js';
import { validateConsentInput } from '../lib/consent-input.js';

export default async function (input, ctx) {
  const user = ctx?.initData?.user;
  const tgId = Number(user?.id);
  if (!Number.isSafeInteger(tgId) || tgId <= 0) {
    throw new EndpointError('A verified Telegram session is required.', { code: 'UNAUTHORIZED' });
  }
  const validation = validateConsentInput(input, POLICY_VERSION);
  if (!validation.ok) {
    const messages = {
      INVALID_CONSENT: 'Unknown consent category.',
      INVALID_CONSENT_CHOICE: 'Consent choice must be an explicit boolean.',
      POLICY_VERSION_MISMATCH: 'The policy has changed. Reload and review it again.',
      OPTIONAL_CONSENT_REQUIRED: 'Optional consent cannot be made mandatory.'
    };
    throw new EndpointError(messages[validation.code], { code: validation.code });
  }
  const { consentType, granted } = validation.value;

  await db.insert(consents).values({
    tgId,
    consentType,
    policyVersion: POLICY_VERSION,
    granted
  }).run();

  // Withdrawal prevents any not-yet-claimed reminder from being delivered.
  // The dispatcher independently rechecks consent after claiming and before Telegram I/O.
  if (consentType === 'health_data_processing' && !granted) {
    await db.update(reminders)
      .set({ status: 'cancelled', sendingAt: 0 })
      .where(and(
        eq(reminders.tgId, tgId),
        eq(reminders.status, 'pending')
      ))
      .run();
  }

  return { ok: true, consentType, granted, policyVersion: POLICY_VERSION };
}
