import { db } from 'sdk';
import { and, desc, eq } from 'sdk/db';
import { consents } from '../schema.js';
import { isLatestConsentGranted } from './consent-state.js';

export const POLICY_VERSION = '2026-12-14-v1';

export async function hasGranted(tgId, consentType) {
  const row = await db.select().from(consents)
    .where(and(
      eq(consents.tgId, Number(tgId)),
      eq(consents.consentType, consentType),
      eq(consents.policyVersion, POLICY_VERSION)
    ))
    .orderBy(desc(consents.createdAt), desc(consents.id))
    .limit(1)
    .get();
  return isLatestConsentGranted(row);
}
