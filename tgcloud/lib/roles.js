
import * as privateConfig from './private-config.js';

// Numeric Telegram IDs are authoritative. Username is never used for authorization.
export function isOwner(telegramId) {
  const id = Number(telegramId);
  return Number.isSafeInteger(id) && Array.isArray(privateConfig.OWNER_TELEGRAM_IDS)
    && privateConfig.OWNER_TELEGRAM_IDS.includes(id);
}

export function publicBotConfig() {
  const supportUsername = String(privateConfig.SUPPORT_USERNAME || 'Farmosia').replace(/^@/, '');
  const botUsername = String(privateConfig.BOT_USERNAME || '').replace(/^@/, '');
  return {
    botUsername,
    supportUsername,
    supportUrl: supportUsername ? `https://t.me/${supportUsername}` : null,
    whatsappNumber: String(privateConfig.WHATSAPP_NUMBER || '9647806412684').replace(/\D/g, ''),
    whatsappUrl: `https://wa.me/${String(privateConfig.WHATSAPP_NUMBER || '9647806412684').replace(/\D/g, '')}`,
    miniAppUrl: privateConfig.MINI_APP_URL || null,
    botOwnerHasPremium: privateConfig.BOT_OWNER_HAS_PREMIUM === true
  };
}
