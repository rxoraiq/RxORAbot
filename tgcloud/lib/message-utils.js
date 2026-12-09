// Pure Telegram message helpers.
export function hasMeaningfulText(value) {
  const text = String(value || '').trim();
  if (!text) return false;

  const withoutEmoji = text
    .replace(/[#*0-9]\uFE0F?\u20E3/gu, '')
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Presentation}\p{Regional_Indicator}\p{Emoji_Modifier}\uFE0F\u200D]/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .trim();

  return withoutEmoji.length > 0;
}

export function getCommand(text) {
  const match = String(text || '').trim()
    .match(/^\/([A-Za-z0-9_]+)(?:@[A-Za-z0-9_]+)?(?:\s|$)/);

  return match ? `/${match[1].toLowerCase()}` : '';
}

const EMOJI_LABELS = new Set([
  'general', 'brand', 'app', 'scan', 'drug', 'premium',
  'reminder', 'privacy', 'support', 'success', 'warning', 'admin'
]);

export function getEmojiLabel(...messages) {
  const source = messages.map(message =>
    `${message?.caption || ''} ${message?.text || ''}`
  ).join(' ').toLowerCase();

  const match = source.match(
    /#(brand|app|scan|drug|premium|reminder|privacy|support|success|warning|admin|general)\b/
  );

  return match && EMOJI_LABELS.has(match[1])
    ? match[1]
    : 'general';
}
