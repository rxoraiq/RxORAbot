import {
  OWNER_TELEGRAM_IDS,
  BOT_USERNAME,
  SUPPORT_USERNAME,
  MINI_APP_URL
} from './private-config.js';

// Telegram numeric user IDs are the authority. Never grant roles by username.
export function isOwner(telegramId) {
  const id = Number(telegramId);
  return Number.isSafeInteger(id) && OWNER_TELEGRAM_IDS.includes(id);
}

export function publicBotConfig() {
  const supportUsername = String(SUPPORT_USERNAME || '').replace(/^@/, '');
  const botUsername = String(BOT_USERNAME || '').replace(/^@/, '');
  return {
    botUsername,
    supportUsername,
    supportUrl: supportUsername ? `https://t.me/${supportUsername}` : null,
    miniAppUrl: MINI_APP_URL || null
  };
}
