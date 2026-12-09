import { db, EndpointError } from 'sdk';
import { desc } from 'sdk/db';
import { premiumEmojiAssets } from '../schema.js';
import { isOwner } from '../lib/roles.js';

export default async function (_input, ctx) {
  if (!isOwner(Number(ctx.initData.user.id))) throw new EndpointError('Owner access required.', { code: 'FORBIDDEN' });
  const rows = await db.select().from(premiumEmojiAssets)
    .orderBy(desc(premiumEmojiAssets.createdAt)).limit(200).all();
  return rows.map((x) => ({
    id: x.id, customEmojiId: x.customEmojiId, fallbackEmoji: x.fallbackEmoji,
    label: x.label, stickerSetName: x.stickerSetName, active: Boolean(x.active), createdAt: x.createdAt
  }));
}
