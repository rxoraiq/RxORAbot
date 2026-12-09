
import { db, EndpointError } from 'sdk';
import { and, eq } from 'sdk/db';
import { activationCodes } from '../schema.js';
import { isOwner } from '../lib/roles.js';

export default async function (input, ctx) {
  if (!isOwner(Number(ctx.initData.user.id))) throw new EndpointError('Owner access required.', { code: 'FORBIDDEN' });
  const id = Number(input?.id);
  if (!Number.isSafeInteger(id) || id <= 0) throw new EndpointError('Invalid activation code record.', { code: 'INVALID_CODE_ID' });

  const result = await db.update(activationCodes)
    .set({ status: 'revoked' })
    .where(and(eq(activationCodes.id, id), eq(activationCodes.status, 'issued')))
    .run();

  if (!result.rowsAffected) throw new EndpointError('Code not found or no longer revocable.', { code: 'CODE_NOT_REVOCABLE' });
  return { ok: true, id, status: 'revoked' };
}
