import { db, EndpointError } from 'sdk';
import { consents } from '../schema.js';
import { POLICY_VERSION } from '../lib/consent.js';

const ALLOWED = new Set([
  'terms_ack',
  'privacy_ack',
  'health_data_processing',
  'optional_analytics',
  'marketing'
]);

export default async function (input, ctx) {
  const tgId = Number(ctx.initData.user.id);
  const consentType = String(input?.consentType || '');
  const granted = input?.granted === true;

  if (!ALLOWED.has(consentType)) {
    throw new EndpointError('Unknown consent category.', { code: 'INVALID_CONSENT' });
  }
  if (input?.policyVersion !== POLICY_VERSION) {
    throw new EndpointError('The policy has changed. Reload and review it again.', { code: 'POLICY_VERSION_MISMATCH' });
  }
  if ((consentType === 'optional_analytics' || consentType === 'marketing') && input?.required === true) {
    throw new EndpointError('Optional consent cannot be made mandatory.', { code: 'OPTIONAL_CONSENT_REQUIRED' });
  }

  await db.insert(consents).values({
    tgId,
    consentType,
    policyVersion: POLICY_VERSION,
    granted
  }).run();

  return { ok: true, consentType, granted, policyVersion: POLICY_VERSION };
}
