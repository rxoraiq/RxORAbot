import { db } from 'sdk';
import { and, desc, eq, gt } from 'sdk/db';
import { subscriptions } from '../schema.js';

export default async function (_input, ctx) {
  const tgId = Number(ctx.initData.user.id);
  const now = Math.floor(Date.now() / 1000);
  const rows = await db.select().from(subscriptions)
    .where(and(eq(subscriptions.tgId, tgId), eq(subscriptions.status, 'active'), gt(subscriptions.endsAt, now)))
    .orderBy(desc(subscriptions.endsAt)).limit(10).all();

  return {
    active: rows.length > 0,
    subscriptions: rows.map((row) => ({
      id: row.id, planSlug: row.planSlug, status: row.status,
      source: row.source, startsAt: row.startsAt, endsAt: row.endsAt,
      autoRenew: Boolean(row.autoRenew)
    }))
  };
}
