
export const messages = {
  en: {
    welcome: 'Welcome to RxORA AI — your intelligent prescription companion.',
    disclaimer: 'RxORA provides informational support only. It does not diagnose, prescribe, calculate doses, or replace a doctor or pharmacist.',
    menu: 'Choose a service:',
    openApp: 'Open the RxORA Mini App from the button below or the bot menu.',
    photoDisabled: 'Prescription intake is not enabled yet. Do not send real prescriptions during this setup stage.',
    help: 'Commands: /start, /menu, /app, /plans, /activate, /terms, /privacy, /support, /paysupport',
    privacy: 'Review the complete Privacy Notice in the RxORA Mini App before sharing personal or health information.',
    unknown: 'I did not understand that. Use /menu to see the available services.',
    paymentSupport: 'For payment questions, refunds or missing entitlements, use /paysupport. Do not send card details, passwords or one-time login codes.'
  },
  ar: {
    welcome: 'أهلاً بك في RxORA AI — رفيقك الذكي لفهم الوصفات الطبية.',
    disclaimer: 'يوفر RxORA معلومات مساعدة فقط. لا يشخّص ولا يصف العلاج ولا يحسب الجرعات ولا يحل محل الطبيب أو الصيدلي.',
    menu: 'اختَر إحدى خدمات RxORA:',
    openApp: 'افتح تطبيق RxORA المصغر من الزر أدناه أو من قائمة البوت.',
    photoDisabled: 'استلام الوصفات غير مفعّل حالياً. لا ترسل وصفات حقيقية خلال مرحلة الإعداد.',
    help: 'الأوامر: /start، /menu، /app، /plans، /activate، /terms، /privacy، /support، /paysupport',
    privacy: 'راجع إشعار الخصوصية الكامل داخل تطبيق RxORA قبل مشاركة بيانات شخصية أو صحية.',
    unknown: 'لم أفهم طلبك. استخدم /menu لعرض الخدمات.',
    paymentSupport: 'للاستفسارات عن الدفع أو الاسترداد أو عدم تفعيل الاشتراك استخدم /paysupport. لا ترسل بيانات البطاقة أو كلمات المرور أو رموز تسجيل الدخول.'
  }
};

export function getLanguage(from) {
  const code = String(from?.language_code || 'en').toLowerCase();
  return code.startsWith('ar') ? 'ar' : 'en';
}

export function t(lang, key) {
  return messages[lang === 'ar' ? 'ar' : 'en'][key] || messages.en[key] || key;
}
