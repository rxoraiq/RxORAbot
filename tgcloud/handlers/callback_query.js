
import { api } from 'sdk';
import { getLanguage, t } from '../lib/i18n.js';
import { getOrCreateUser } from '../lib/users.js';
import { publicBotConfig } from '../lib/roles.js';

export default async function (query) {
  const message = query.message;
  const chatId = message?.chat?.id;
  const threadId = message?.message_thread_id;
  const user = await getOrCreateUser(query.from);
  const lang = user?.language === 'ar' ? 'ar' : getLanguage(query.from);
  const action = String(query.data || '');

  await api.answerCallbackQuery({ callback_query_id: query.id });

  if (!chatId) return;

  const textByAction = {
    scan: lang === 'ar'
      ? 'قراءة الوصفات ستُفعّل بعد إعداد الرفع الآمن ومزود OCR. لا ترسل وصفات حقيقية الآن.'
      : 'Prescription scanning will be enabled after secure uploads and OCR provider setup. Do not send real prescriptions yet.',
    drugs: lang === 'ar'
      ? 'قاعدة الأدوية الموثوقة لم تُربط بعد. لن نعرض نتائج دوائية تجريبية على أنها معلومات طبية.'
      : 'The authoritative medication database is not connected yet. We will not present demo results as clinical information.',
    reminders: lang === 'ar'
      ? 'إدارة التذكيرات قيد الإعداد. لا تعتمد على البوت حالياً لتنبيه جرعات علاجية.'
      : 'Reminder management is being configured. Do not rely on this bot for medication-dose alerts.',
    legal: lang === 'ar' ? 'افتح مركز الشروط والخصوصية من تطبيق RxORA.' : 'Open the Terms and Privacy Center in the RxORA Mini App.',
    help: t(lang, 'help')
  };

  if (action === 'plans') {
    const config = publicBotConfig();
    await api.sendMessage({
      chat_id: chatId,
      ...(threadId ? { message_thread_id: threadId } : {}),
      text: lang === 'ar' ? 'اعرض الخطط والأسعار المعتمدة داخل RxORA.' : 'View current plans and approved prices inside RxORA.',
      reply_markup: config.miniAppUrl ? {
        inline_keyboard: [[{ text: lang === 'ar' ? 'عرض الخطط' : 'View plans', web_app: { url: config.miniAppUrl }, style: 'success' }]]
      } : undefined
    });
    return;
  }

  if (textByAction[action]) {
    await api.sendMessage({
      chat_id: chatId,
      ...(threadId ? { message_thread_id: threadId } : {}),
      text: textByAction[action]
    });
  }
}
