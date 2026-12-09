import { api } from 'sdk';
import { getOrCreateUser } from '../lib/users.js';
import { getLanguage, t } from '../lib/i18n.js';

function mainKeyboard(lang) {
  const ar = lang === 'ar';
  return {
    inline_keyboard: [
      [
        { text: ar ? '📷 قراءة وصفة' : '📷 Scan prescription', callback_data: 'scan' },
        { text: ar ? '💊 معلومات دواء' : '💊 Drug information', callback_data: 'drugs' }
      ],
      [
        { text: ar ? '⏰ التذكيرات' : '⏰ Reminders', callback_data: 'reminders' },
        { text: ar ? '⚙️ الإعدادات' : '⚙️ Settings', callback_data: 'settings' }
      ],
      [
        { text: ar ? '🔐 الخصوصية' : '🔐 Privacy', callback_data: 'privacy' },
        { text: ar ? '❔ المساعدة' : '❔ Help', callback_data: 'help' }
      ]
    ]
  };
}

export default async function (message) {
  const chatId = message.chat?.id;
  const from = message.from;
  if (!chatId || !from) return;

  const lang = getLanguage(from);
  await getOrCreateUser(from);

  if (message.photo || message.document) {
    await api.sendMessage({
      chat_id: chatId,
      text: t(lang, 'photoDisabled')
    });
    return;
  }

  const text = String(message.text || '').trim();
  if (text.startsWith('/start') || text.startsWith('/menu')) {
    await api.sendMessage({
      chat_id: chatId,
      text: `${t(lang, 'welcome')}\n\n${t(lang, 'disclaimer')}\n\n${t(lang, 'menu')}`,
      reply_markup: mainKeyboard(lang)
    });
    return;
  }

  if (text.startsWith('/app')) {
    await api.sendMessage({ chat_id: chatId, text: t(lang, 'openApp') });
    return;
  }
  if (text.startsWith('/privacy')) {
    await api.sendMessage({ chat_id: chatId, text: t(lang, 'privacy') });
    return;
  }
  if (text.startsWith('/help')) {
    await api.sendMessage({ chat_id: chatId, text: t(lang, 'help') });
    return;
  }

  await api.sendMessage({
    chat_id: chatId,
    text: t(lang, 'unknown'),
    reply_markup: mainKeyboard(lang)
  });
}
