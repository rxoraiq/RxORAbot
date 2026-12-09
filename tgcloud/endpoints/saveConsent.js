import { db } from 'sdk';
import { consents } from '../schema.js';
import { EndpointError } from 'sdk';
import { POLICY_VERSION } from '../lib/consent.js';

const ALLOWED = new Set(['terms_ack', 'privacy_ack', 'health_data_processing', 'optional_analytics']);

export default async function (input, ctx) {
  const tgId = Number(ctx.initData.user.id);
  const type = String(input?.consentType || '');
  const granted = input?.granted === true;

  if (!ALLOWED.has(type)) throw new EndpointError('Unknown consent category', { code: 'INVALID_CONSENT' });
  if (input?.policyVersion !== POLICY_VERSION) {
    throw new EndpointError('The policy version has changed. Reload the app.', { code: 'POLICY_VERSION_MISMATCH' });
  }

  await db.insert(consents).values({
    tgId,
    consentType: type,
    policyVersion: POLICY_VERSION,
    granted
  }).run();

  return { ok: true, consentType: type, granted, policyVersion: POLICY_VERSION };
}
