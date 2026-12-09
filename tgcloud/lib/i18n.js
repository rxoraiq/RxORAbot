export const messages = {
  en: {
    welcome: 'Welcome to RxORA AI — your intelligent prescription companion.',
    disclaimer: 'RxORA provides informational support only. It does not diagnose, prescribe, or replace a doctor or pharmacist.',
    menu: 'Choose a service:',
    openApp: 'Open the RxORA Mini App from the bot menu button.',
    photoDisabled: 'Prescription scanning is not enabled yet. Please do not send real prescriptions during this setup stage.',
    help: 'Commands: /start, /menu, /app, /privacy, /help',
    privacy: 'Privacy first: do not send health documents until the privacy notice and secure upload workflow are enabled.',
    unknown: 'I did not understand that. Use /menu to see the available services.'
  },
  ar: {
    welcome: 'أهلاً بك في RxORA AI — رفيقك الذكي لفهم الوصفات الطبية.',
    disclaimer: 'يوفر RxORA معلومات مساعدة فقط، ولا يشخّص أو يصف العلاج ولا يحل محل الطبيب أو الصيدلي.',
    menu: 'اختَر إحدى خدمات RxORA:',
    openApp: 'افتح تطبيق RxORA المصغر من زر القائمة في البوت.',
    photoDisabled: 'ميزة قراءة الوصفات غير مفعّلة بعد. يرجى عدم إرسال وصفات طبية حقيقية خلال مرحلة الإعداد.',
    help: 'الأوامر: /start، /menu، /app، /privacy، /help',
    privacy: 'الخصوصية أولاً: لا ترسل مستندات صحية قبل تفعيل سياسة الخصوصية ومسار الرفع الآمن.',
    unknown: 'لم أفهم طلبك. استخدم /menu لعرض الخدمات.'
  }
};

export function getLanguage(from) {
  const code = String(from?.language_code || 'en').toLowerCase();
  return code.startsWith('ar') ? 'ar' : 'en';
}

export function t(lang, key) {
  return messages[lang === 'ar' ? 'ar' : 'en'][key] || messages.en[key] || key;
}
