import { getPremiumEmojiId } from './premium-emoji.js';

export async function buildMainKeyboard(lang, isPrivate, config) {
  const ar = lang === 'ar';
  const labels = ['app','scan','drug','premium','reminder','privacy','support','general'];
  const emojiRows = await Promise.all(labels.map((label) => getPremiumEmojiId(label)));
  const emoji = Object.fromEntries(labels.map((label, index) => [label, emojiRows[index]]));
  const icon = (label) => config.botOwnerHasPremium && emoji[label]?.id
    ? { icon_custom_emoji_id: emoji[label].id } : {};
  const rows = [];

  if (isPrivate && config.miniAppUrl) {
    rows.push([{
      text: ar ? 'فتح تطبيق RxORA' : 'Open RxORA Mini App',
      web_app: { url: config.miniAppUrl },
      style: 'success',
      ...icon('app')
    }]);
  }

  rows.push(
    [
      { text: ar ? 'قارئ الوصفات' : 'Prescription Reader', callback_data: 'scan', style: 'primary', ...icon('scan') },
      { text: ar ? 'معلومات الأدوية' : 'Drug Information', callback_data: 'drugs', style: 'primary', ...icon('drug') }
    ],
    [
      { text: ar ? 'خطط الاشتراك' : 'Premium Plans', callback_data: 'plans', style: 'success', ...icon('premium') },
      { text: ar ? 'التذكيرات' : 'Reminders', callback_data: 'reminders', style: 'primary', ...icon('reminder') }
    ],
    [
      { text: ar ? 'الشروط والخصوصية' : 'Terms & Privacy', callback_data: 'legal', style: 'primary', ...icon('privacy') },
      { text: ar ? 'المساعدة' : 'Help', callback_data: 'help', style: 'primary', ...icon('general') }
    ]
  );

  if (config.supportUrl) {
    rows.push([{
      text: ar ? 'التواصل مع الدعم' : 'Contact Support',
      url: config.supportUrl,
      style: 'primary',
      ...icon('support')
    }]);
  }

  return { inline_keyboard: rows };
}
