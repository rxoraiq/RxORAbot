
import { api } from 'sdk';
import { getLanguage, t } from '../lib/i18n.js';
import { getOrCreateUser } from '../lib/users.js';
import { publicBotConfig } from '../lib/roles.js';
import { buildMiniAppPageUrl } from '../lib/miniapp-url.js';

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
    legal: lang === 'ar' ? 'افتح مركز الشروط والخصوصية من تطبيق RxORA.' : 'Open the Terms and Privacy Center in the RxORA Mini App.',
    help: t(lang, 'help')
  };

  if (action === 'reminders') {
    const config = publicBotConfig();
    await api.sendMessage({
      chat_id: chatId,
      ...(threadId ? { message_thread_id: threadId } : {}),
      text: lang === 'ar'
        ? 'يمكنك تنظيم المواعيد المحفوظة من تطبيق RxORA. تنبيه مهم: الإرسال التلقائي معطّل حالياً؛ لا تعتمدي عليه لتذكير جرعات العلاج أو لأي حالة حرجة. استخدمي وسيلة تذكير موثوقة مستقلة.'
        : 'You can manage saved entries in RxORA. Important: automatic delivery is currently disabled. Do not rely on RxORA for medication-dose or time-critical alerts; use an independent reliable reminder.',
      reply_markup: buildMiniAppPageUrl(config.miniAppUrl, 'schedule') ? {
        inline_keyboard: [[{ text: lang === 'ar' ? 'فتح التذكيرات في RxORA' : 'Open reminders in RxORA', web_app: { url: buildMiniAppPageUrl(config.miniAppUrl, 'schedule') }, style: 'primary' }]]
      } : undefined
    });
    return;
  }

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
