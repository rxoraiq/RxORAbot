import { api } from 'sdk';
import { getLanguage, t } from '../lib/i18n.js';
import { getOrCreateUser } from '../lib/users.js';
import { publicBotConfig } from '../lib/roles.js';
import { buildMainKeyboard } from '../lib/bot-menu.js';
import { getBotActionResponse } from '../lib/bot-actions.js';

export default async function (query) {
  if (!query?.id) return;

  const message = query.message;
  const chatId = message?.chat?.id;
  const threadId = message?.message_thread_id;

  await api.answerCallbackQuery({ callback_query_id: query.id });

  if (!chatId || !query.from) return;

  const user = await getOrCreateUser(query.from);
  const lang = user?.language === 'ar' ? 'ar' : getLanguage(query.from);
  const action = String(query.data || '');
  const config = publicBotConfig();

  if (action === 'menu') {
    await api.sendMessage({
      chat_id: chatId,
      ...(threadId ? { message_thread_id: threadId } : {}),
      text: t(lang, 'menu'),
      reply_markup: await buildMainKeyboard(lang, message.chat.type === 'private', config),
      link_preview_options: { is_disabled: true }
    });
    return;
  }

  const response = getBotActionResponse(action, lang, config);
  if (!response) return;

  await api.sendMessage({
    chat_id: chatId,
    ...(threadId ? { message_thread_id: threadId } : {}),
    ...response
  });
}
