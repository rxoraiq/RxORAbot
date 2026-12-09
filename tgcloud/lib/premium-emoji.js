
import { api, db } from 'sdk';
import { and, eq } from 'sdk/db';
import { premiumEmojiAssets } from '../schema.js';

const VALID_LABELS = new Set([
  'general', 'brand', 'app', 'scan', 'drug', 'premium',
  'reminder', 'privacy', 'support', 'success', 'warning', 'admin'
]);

function labelFromMessage(message) {
  const source = `${message.caption || ''} ${message.text || ''}`.toLowerCase();
  const match = source.match(/#(brand|app|scan|drug|premium|reminder|privacy|support|success|warning|admin|general)\b/);
  return match && VALID_LABELS.has(match[1]) ? match[1] : 'general';
}

export async function capturePremiumEmojis(message, ownerId) {
  const target = message.reply_to_message || message;
  const entities = [
    ...(Array.isArray(target.entities) ? target.entities : []),
    ...(Array.isArray(target.caption_entities) ? target.caption_entities : [])
  ];
  const ids = [...new Set(entities
    .filter((entity) => entity.type === 'custom_emoji' && entity.custom_emoji_id)
    .map((entity) => String(entity.custom_emoji_id)))];

  if (!ids.length) return 0;
  const label = labelFromMessage(target);
  const stickers = await api.getCustomEmojiStickers({ custom_emoji_ids: ids });
  let saved = 0;

  for (const sticker of stickers || []) {
    const customEmojiId = String(sticker.custom_emoji_id || '');
    if (!customEmojiId) continue;

    const existing = await db.select().from(premiumEmojiAssets)
      .where(eq(premiumEmojiAssets.customEmojiId, customEmojiId)).get();

    const values = {
      customEmojiId,
      fallbackEmoji: String(sticker.emoji || '✦'),
      label,
      stickerSetName: sticker.set_name || null,
      fileId: sticker.file_id || null,
      fileUniqueId: sticker.file_unique_id || null,
      active: true,
      submittedBy: Number(ownerId),
      updatedAt: Math.floor(Date.now() / 1000)
    };

    if (existing) {
      await db.update(premiumEmojiAssets).set(values)
        .where(eq(premiumEmojiAssets.customEmojiId, customEmojiId)).run();
    } else {
      await db.insert(premiumEmojiAssets).values(values).run();
    }
    saved += 1;
  }
  return saved;
}

export async function getPremiumEmojiId(label = 'general') {
  const requested = VALID_LABELS.has(label) ? label : 'general';
  let row = await db.select().from(premiumEmojiAssets)
    .where(and(eq(premiumEmojiAssets.active, true), eq(premiumEmojiAssets.label, requested)))
    .limit(1).get();

  if (!row && requested !== 'general') {
    row = await db.select().from(premiumEmojiAssets)
      .where(and(eq(premiumEmojiAssets.active, true), eq(premiumEmojiAssets.label, 'general')))
      .limit(1).get();
  }
  return row ? { id: row.customEmojiId, fallback: row.fallbackEmoji } : null;
}

export function customEmojiHtml(asset, enabled) {
  if (!enabled || !asset?.id) return String(asset?.fallback || '');
  const safeId = String(asset.id).replace(/[^\d]/g, '');
  const fallback = String(asset.fallback || '✦').replace(/[<>&"]/g, '');
  return safeId ? `<tg-emoji emoji-id="${safeId}">${fallback}</tg-emoji>` : fallback;
}
