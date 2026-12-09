
import { db, EndpointError } from 'sdk';
import { and, eq } from 'sdk/db';
import { premiumEmojiAssets } from '../schema.js';
import { isOwner } from '../lib/roles.js';

const LABELS = new Set(['general','brand','app','scan','drug','premium','reminder','privacy','support','success','warning','admin']);

export default async function (input, ctx) {
  if (!isOwner(Number(ctx.initData.user.id))) throw new EndpointError('Owner access required.', { code: 'FORBIDDEN' });
  const id = Number(input?.id);
  const active = input?.active === true;
  const label = String(input?.label || 'general');
  if (!Number.isInteger(id) || id <= 0) throw new EndpointError('Invalid emoji asset.', { code: 'INVALID_ASSET' });
  if (!LABELS.has(label)) throw new EndpointError('Unsupported emoji category.', { code: 'INVALID_LABEL' });

  await db.update(premiumEmojiAssets)
    .set({ active, label, updatedAt: Math.floor(Date.now() / 1000) })
    .where(eq(premiumEmojiAssets.id, id)).run();
  return { ok: true };
}
