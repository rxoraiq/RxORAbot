
import { api } from 'sdk';
import { publicBotConfig } from '../lib/roles.js';

export default async function () {
  const config = publicBotConfig();

  const en = [
    { command: 'start', description: 'Start RxORA AI' },
    { command: 'menu', description: 'Open the main menu' },
    { command: 'app', description: 'Open RxORA Mini App' },
    { command: 'plans', description: 'View Premium plans' },
    { command: 'activate', description: 'Redeem an activation code' },
    { command: 'privacy', description: 'Read the Privacy Notice' },
    { command: 'terms', description: 'Read the Terms of Service' },
    { command: 'support', description: 'Contact RxORA support' },
    { command: 'paysupport', description: 'Payment support and refund help' },
    { command: 'help', description: 'Help and safety information' }
  ];
  const ar = [
    { command: 'start', description: 'بدء استخدام RxORA' },
    { command: 'menu', description: 'القائمة الرئيسية' },
    { command: 'app', description: 'فتح تطبيق RxORA' },
    { command: 'plans', description: 'عرض خطط الاشتراك' },
    { command: 'activate', description: 'تفعيل كود اشتراك' },
    { command: 'privacy', description: 'سياسة الخصوصية' },
    { command: 'terms', description: 'شروط الاستخدام' },
    { command: 'support', description: 'التواصل مع الدعم' },
    { command: 'paysupport', description: 'دعم المدفوعات والاسترداد' },
    { command: 'help', description: 'المساعدة والسلامة' }
  ];

  await api.setMyCommands({ commands: en, language_code: 'en' });
  await api.setMyCommands({ commands: ar, language_code: 'ar' });

  // Bot API 10.5: safe private-bot defaults + topics for user-organized service threads.
  await api.setMySettings({
    can_join_groups: false,
    can_read_all_group_messages: false,
    can_connect_to_business: false,
    can_manage_bots: false,
    can_communicate_with_bots: false,
    supports_guest_queries: false,
    supports_join_request_queries: false,
    has_topics_enabled: true,
    allows_users_to_create_topics: true,
    has_topic_sidebar: true,
    callback_query_mode: 'default'
  });

  await api.setMyName({ name: 'RxORA AI', language_code: 'en' });
  await api.setMyName({ name: 'RxORA AI', language_code: 'ar' });
  await api.setMyShortDescription({
    short_description: 'Intelligent prescription and medication information companion.',
    language_code: 'en'
  });
  await api.setMyShortDescription({
    short_description: 'مساعد ذكي لفهم الوصفات والمعلومات الدوائية.',
    language_code: 'ar'
  });
  await api.setMyDescription({
    description: 'RxORA helps organize medication information and explain prescription text. It does not diagnose, prescribe or replace a pharmacist or physician. Do not send emergency requests.',
    language_code: 'en'
  });
  await api.setMyDescription({
    description: 'يساعد RxORA على تنظيم المعلومات الدوائية وشرح نص الوصفات. لا يشخّص ولا يصف العلاج ولا يحل محل الطبيب أو الصيدلي. لا تستخدمه للطوارئ.',
    language_code: 'ar'
  });

  if (config.miniAppUrl) {
    await api.setChatMenuButton({
      menu_button: {
        type: 'web_app',
        text: 'RxORA AI',
        web_app: { url: config.miniAppUrl }
      }
    });
  }

  return { ok: true, commands: en.length + ar.length, botApiSettings: '10.5' };
}
