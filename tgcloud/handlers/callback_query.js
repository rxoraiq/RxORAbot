import { api } from 'sdk';
import { getLanguage, t } from '../lib/i18n.js';

export default async function (query) {
  const chatId = query.message?.chat?.id;
  const messageId = query.message?.message_id;
  const lang = getLanguage(query.from);
  const action = String(query.data || '');

  await api.answerCallbackQuery({ callback_query_id: query.id });

  const textByAction = {
    scan: lang === 'ar'
      ? 'قراءة الوصفات ستُفعّل بعد إعداد الرفع الآمن ومزود OCR. لا ترسل وصفات حقيقية الآن.'
      : 'Prescription scanning will be enabled after secure uploads and OCR provider setup. Do not send real prescriptions yet.',
    drugs: lang === 'ar'
      ? 'قاعدة الأدوية الموثوقة لم تُربط بعد. لن نعرض نتائج دوائية تجريبية على أنها معلومات طبية.'
      : 'The authoritative medication database is not connected yet. We will not present demo results as clinical information.',
    reminders: lang === 'ar'
      ? 'إدارة التذكيرات قيد الإعداد. لا تعتمد على البوت حالياً لتنبيه جرعات علاجية.'
      : 'Reminder management is being configured. Do not rely on this bot for medication-dose alerts yet.',
    settings: lang === 'ar' ? 'الإعدادات ستكون داخل Mini App.' : 'Settings will be available inside the Mini App.',
    privacy: t(lang, 'privacy'),
    help: t(lang, 'help')
  };

  if (chatId && textByAction[action]) {
    await api.sendMessage({ chat_id: chatId, text: textByAction[action] });
  }
}
