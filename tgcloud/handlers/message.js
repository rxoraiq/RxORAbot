import { api, db } from 'sdk';
import { getOrCreateUser } from '../lib/users.js';
import { getLanguage, t } from '../lib/i18n.js';
import { isOwner, publicBotConfig } from '../lib/roles.js';
import { users, consents, prescriptions, reminders } from '../schema.js';

function mainKeyboard(lang, isPrivate) {
  const ar = lang === 'ar';
  const config = publicBotConfig();
  const rows = [];

  if (isPrivate && config.miniAppUrl) {
    rows.push([{
      text: ar ? '✨ فتح تطبيق RxORA' : '✨ Open RxORA Mini App',
      web_app: { url: config.miniAppUrl }
    }]);
  }

  rows.push(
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
  );

  if (config.supportUrl) {
    rows.push([{ text: ar ? '🆘 التواصل مع الدعم' : '🆘 Contact Support', url: config.supportUrl }]);
  }
  return { inline_keyboard: rows };
}

async function sendAdminSummary(chatId) {
  const [userCount, consentCount, prescriptionCount, reminderCount] = await Promise.all([
    db.$count(users),
    db.$count(consents),
    db.$count(prescriptions),
    db.$count(reminders)
  ]);
  await api.sendMessage({
    chat_id: chatId,
    text: [
      'RxORA Owner Dashboard',
      '',
      `Registered users: ${userCount}`,
      `Consent records: ${consentCount}`,
      `Prescription records: ${prescriptionCount}`,
      `Reminder records: ${reminderCount}`,
      '',
      'Support account is contact-only and has no administrative access.'
    ].join('\n')
  });
}

export default async function (message) {
  const chatId = message.chat?.id;
  const from = message.from;
  if (!chatId || !from) return;

  const lang = getLanguage(from);
  const isPrivate = message.chat?.type === 'private';
  await getOrCreateUser(from);

  if (message.photo || message.document) {
    await api.sendMessage({ chat_id: chatId, text: t(lang, 'photoDisabled') });
    return;
  }

  const text = String(message.text || '').trim();
  const command = text.split(/\s+/, 1)[0].split('@')[0].toLowerCase();

  if (command === '/start' || command === '/menu') {
    const config = publicBotConfig();
    await api.sendMessage({
      chat_id: chatId,
      text: `${t(lang, 'welcome')}\n\n${t(lang, 'disclaimer')}\n\n${t(lang, 'menu')}\n\nBot: @${config.botUsername}`,
      reply_markup: mainKeyboard(lang, isPrivate)
    });
    return;
  }

  if (command === '/app') {
    const config = publicBotConfig();
    if (!isPrivate || !config.miniAppUrl) {
      await api.sendMessage({ chat_id: chatId, text: t(lang, 'openApp') });
      return;
    }
    await api.sendMessage({
      chat_id: chatId,
      text: t(lang, 'openApp'),
      reply_markup: { inline_keyboard: [[{
        text: lang === 'ar' ? 'فتح RxORA' : 'Open RxORA',
        web_app: { url: config.miniAppUrl }
      }]] }
    });
    return;
  }

  if (command === '/id') {
    await api.sendMessage({
      chat_id: chatId,
      text: isPrivate
        ? `Your Telegram ID: ${from.id}`
        : (lang === 'ar' ? 'استخدم هذا الأمر في المحادثة الخاصة مع البوت حفاظاً على الخصوصية.' : 'Use this command in the private chat with the bot for privacy.')
    });
    return;
  }

  if (command === '/support') {
    const config = publicBotConfig();
    await api.sendMessage({
      chat_id: chatId,
      text: lang === 'ar' ? 'للتواصل مع فريق الدعم:' : 'Contact the RxORA support account:',
      reply_markup: { inline_keyboard: [[{
        text: '@' + config.supportUsername,
        url: config.supportUrl
      }]] }
    });
    return;
  }

  if (command === '/admin') {
    if (!isPrivate || !isOwner(from.id)) {
      await api.sendMessage({
        chat_id: chatId,
        text: lang === 'ar' ? 'هذا الأمر مخصص لمالك البوت فقط.' : 'This command is restricted to the bot owner.'
      });
      return;
    }
    await sendAdminSummary(chatId);
    return;
  }

  if (command === '/privacy') {
    await api.sendMessage({ chat_id: chatId, text: t(lang, 'privacy') });
    return;
  }
  if (command === '/help') {
    await api.sendMessage({ chat_id: chatId, text: `${t(lang, 'help')}\n/id — show your Telegram ID\n/support — contact support` });
    return;
  }

  await api.sendMessage({
    chat_id: chatId,
    text: t(lang, 'unknown'),
    reply_markup: mainKeyboard(lang, isPrivate)
  });
}
