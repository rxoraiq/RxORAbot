function menuButton(lang) {
  return {
    text: lang === 'ar' ? 'القائمة الرئيسية' : 'Main menu',
    callback_data: 'menu',
    style: 'primary'
  };
}

function appButton(lang, miniAppUrl) {
  if (!miniAppUrl) return null;
  return {
    text: lang === 'ar' ? 'فتح تطبيق RxORA' : 'Open RxORA Mini App',
    web_app: { url: miniAppUrl },
    style: 'success'
  };
}

function withNavigation(lang, rows = []) {
  return {
    reply_markup: {
      inline_keyboard: [...rows, [menuButton(lang)]]
    }
  };
}

export function getBotActionResponse(action, lang, config = {}) {
  const ar = lang === 'ar';
  const app = appButton(lang, config.miniAppUrl);
  const appRows = app ? [[app]] : [];

  switch (action) {
    case 'scan':
      return {
        text: ar
          ? 'قارئ الوصفات غير متاح حالياً. لم تُفعّل بعد بوابة رفع الملفات الآمن ومعالجة OCR؛ لذلك لا ترسل وصفة أو مستنداً طبياً حقيقياً إلى البوت. سنعلن عن الخدمة بعد اكتمال الاختبارات.'
          : 'Prescription scanning is not available yet. Secure file intake and OCR are not enabled, so do not send real prescriptions or medical documents to this bot. The service will be announced after validation.',
        ...withNavigation(lang, appRows)
      };

    case 'drugs':
      return {
        text: ar
          ? 'البحث الدوائي غير متاح حالياً؛ لم يُربط بعد مصدر دوائي مرجعي موثوق. لن نعرض نتائج تجريبية أو غير متحققة على أنها معلومات سريرية.'
          : 'Medication search is not available yet because an authoritative drug reference has not been connected. RxORA will not present demo or unverified results as clinical information.',
        ...withNavigation(lang, appRows)
      };

    case 'reminders':
      return {
        text: ar
          ? 'إدارة التذكيرات غير مفعّلة حالياً. لا تعتمد على البوت لتنبيهك بمواعيد الأدوية أو الجرعات إلى أن تُطلق الخدمة وتُختبر.'
          : 'Medication reminders are not enabled yet. Do not rely on this bot for medication or dose alerts until the feature is released and tested.',
        ...withNavigation(lang, appRows)
      };

    case 'plans':
      return {
        text: ar
          ? 'يمكنك مراجعة خطط RxORA والأسعار المعتمدة داخل التطبيق. لا تُكمل أي دفع إذا لم تظهر لك تفاصيل الخطة والسعر بوضوح.'
          : 'Review the approved RxORA plans and prices inside the Mini App. Do not proceed with a payment unless the plan and price are clearly displayed.',
        ...withNavigation(lang, appRows)
      };

    case 'legal': {
      const base = String(config.miniAppUrl || '').replace(/\/+$/, '');
      const locale = ar ? 'ar' : 'en';
      const legalRows = base ? [[
        { text: ar ? 'شروط الاستخدام' : 'Terms of Service', url: `${base}/legal/terms-${locale}.html` },
        { text: ar ? 'سياسة الخصوصية' : 'Privacy Notice', url: `${base}/legal/privacy-${locale}.html` }
      ]] : appRows;
      return {
        text: ar
          ? 'راجع شروط الاستخدام وإشعار الخصوصية قبل مشاركة أي معلومات شخصية أو صحية.'
          : 'Review the Terms of Service and Privacy Notice before sharing personal or health information.',
        ...withNavigation(lang, legalRows)
      };
    }

    case 'help':
      return {
        text: ar
          ? 'مركز مساعدة RxORA\n\n/start أو /menu — القائمة الرئيسية\n/app — فتح التطبيق\n/plans — خطط الاشتراك\n/activate — تفعيل كود\n/terms — شروط الاستخدام\n/privacy — الخصوصية\n/support — التواصل مع الدعم\n/paysupport — دعم المدفوعات\n\nلا ترسل كلمات المرور أو رموز تسجيل الدخول أو بيانات الدفع.'
          : 'RxORA Help Center\n\n/start or /menu — main menu\n/app — open the Mini App\n/plans — subscription plans\n/activate — redeem a code\n/terms — Terms of Service\n/privacy — Privacy Notice\n/support — contact support\n/paysupport — payment support\n\nNever send passwords, login codes or payment-card details.',
        ...withNavigation(lang, appRows)
      };

    case 'app':
      return {
        text: ar
          ? (config.miniAppUrl ? 'افتح تطبيق RxORA من الزر أدناه.' : 'رابط تطبيق RxORA غير متاح حالياً.')
          : (config.miniAppUrl ? 'Open the RxORA Mini App using the button below.' : 'The RxORA Mini App link is not available right now.'),
        ...withNavigation(lang, appRows)
      };

    case 'support':
      return {
        text: ar ? 'للتواصل مع فريق دعم RxORA:' : 'Contact the RxORA support team:',
        ...withNavigation(lang, config.supportUrl ? [[{
          text: config.supportUsername ? `@${config.supportUsername}` : (ar ? 'فتح الدعم' : 'Open support'),
          url: config.supportUrl,
          style: 'primary'
        }]] : [])
      };

    default:
      return null;
  }
}
