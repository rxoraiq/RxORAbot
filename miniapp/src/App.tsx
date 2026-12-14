import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity, AlertTriangle, ArrowLeft, ArrowRight, ArrowUpRight, BadgeCheck,
  Bell, BookOpen, Calculator, Camera, Check, ChevronDown, ChevronRight,
  CircleHelp, Clipboard, Clock3, CreditCard, FileImage, FileText, FlaskConical,
  FolderOpen, Globe2, HeartPulse, House, Languages, LockKeyhole,
  MessageCircle, Paperclip, Pill, Plus, ScanLine, Settings2, ShieldAlert,
  ShieldCheck, Sparkles, Sun, Upload, UserRound, X, Zap, Bot, RotateCcw,
  Copy, Trash2, ExternalLink, Smartphone, Stethoscope, FilePlus2, Maximize2
} from 'lucide-react';
import { getInitialPage } from './reminder-route.js';
import { callEndpoint } from './serverless';
import { checkAiGatewayHealth, callAiGateway, callAiChat, revokeAiChatConsent, AI_CHAT_PRIVACY_POLICY_VERSION } from './aiGateway';
import { isLocalPreviewRuntime, telegramApp } from './telegram';
import MedicalCalculationWorkspace, { type CalculationHistoryEntry } from './MedicalCalculationWorkspace';

type Lang = 'en' | 'ar';
type Theme = 'dark' | 'light' | 'black';
type Page = 'home' | 'assistant' | 'scan' | 'calculator' | 'clinical' | 'notifications' | 'schedule' | 'premium' | 'profile' | 'settings' | 'legal' | 'admin';
type Plan = {
  slug: string; nameEn: string; nameAr: string; descriptionEn: string; descriptionAr: string;
  durationUnit: 'month' | 'day'; durationValue: number; priceStars: number | null;
  active: boolean; allowRecurring: boolean; configured: boolean; sortOrder?: number;
};
type Profile = {
  telegramId: number; firstName: string; username?: string; language: Lang; timezone: string;
  policyVersion: string; privacyAcknowledged: boolean; termsAcknowledged: boolean;
  healthProcessingGranted: boolean; isOwner: boolean; botUsername: string;
  supportUsername: string; supportUrl: string | null; whatsappNumber: string; whatsappUrl: string;
  photoUrl?: string | null; botOwnerHasPremium?: boolean;
  premiumEmojiId?: string | null; premiumEmojiFallback?: string | null;
  subscription?: { planSlug: string; endsAt: number; autoRenew: boolean; status: string } | null;
};
type Billing = { plans: Plan[]; subscription: Profile['subscription']; isOwner: boolean; pricesPending: boolean };
type AdminOverview = Record<string, number>;
type AIProviderId = 'openai' | 'groq' | 'deepseek' | 'openrouter' | 'together' | 'mistral' | 'zai' | 'cloudflare';
type ProviderDirectoryEntry = {
  id: string; name: string; category: string; offerSummary: string; compatibility: string;
  providerKey: AIProviderId | null; integrationState: 'chat_and_provider_catalog' | 'chat_and_public_catalog' | 'chat_only' | 'directory_only';
  freeEntitlementVerified: false; sourceId: string; sourceUrl: string; sourceSnapshot: string;
};
type ProviderDirectorySource = { id: string; name: string; url: string; repository: string; license: string; role: string; snapshot: string };
type ProviderConnectionSummary = { id: string; provider: AIProviderId; connectionStatus: string; hasCredential: boolean; accountContextConfigured?: boolean };
type AIModelSummary = {
  id: string; provider: AIProviderId; providerLabel: string; label: string; modelId: string; costTier: 'free' | 'paid'; allowedByPolicy: boolean;
  active: boolean; isDefault: boolean; keyConfigured: boolean; cooldownUntil?: string | null; providerCooldownUntil?: string | null;
  billingTier: 'free' | 'paid'; accessTier: 'free' | 'premium';
  lastTest: { ok: boolean; latencyMs: number | null; checkedAt: string | null; errorCode: string | null } | null;
};
const AI_PROVIDER_OPTIONS: Array<{id:AIProviderId;label:string;example:string}> = [
  {id:'openai',label:'OpenAI',example:'gpt-4.1-mini'},
  {id:'groq',label:'Groq',example:'openai/gpt-oss-20b'},
  {id:'deepseek',label:'DeepSeek',example:'deepseek-chat'},
  {id:'openrouter',label:'OpenRouter',example:'openrouter/free'},
  {id:'together',label:'Together AI',example:'meta-llama/Llama-3.3-70B-Instruct-Turbo'},
  {id:'mistral',label:'Mistral AI',example:'mistral-small-latest'},
  {id:'zai',label:'Z.AI',example:'glm-4.7-flash'},
  {id:'cloudflare',label:'Cloudflare Workers AI',example:'@cf/zai-org/glm-4.7-flash'}
];
const AI_MODEL_PRESETS: Array<{provider:AIProviderId;label:string;modelId:string;billingTier:'free'|'paid'}> = [
  {provider:'openrouter',label:'Google Gemma 4 26B A4B · Free',modelId:'google/gemma-4-26b-a4b-it:free',billingTier:'free'},
  {provider:'openrouter',label:'Google Gemma 4 31B · Free',modelId:'google/gemma-4-31b-it:free',billingTier:'free'},
  {provider:'openrouter',label:'Baidu ERNIE 5.5 Flash Preview · Free',modelId:'baidu/ernie-5.5-flash-preview:free',billingTier:'free'},
  {provider:'openrouter',label:'Meta Muse Ember 1.1 · Free',modelId:'meta/muse-ember-1.1:free',billingTier:'free'},
  {provider:'openrouter',label:'NVIDIA Nemotron 3.5 Super VL · Free',modelId:'nvidia/nemotron-3.5-super-vl:free',billingTier:'free'},
  {provider:'openrouter',label:'NVIDIA Nemotron 3.5 Lightning · Free',modelId:'nvidia/nemotron-3.5-lightning:free',billingTier:'free'},
  {provider:'openrouter',label:'Recursive Flint 1.1 · Free',modelId:'recursive/flint-v1.1:free',billingTier:'free'},
  {provider:'openrouter',label:'OpenAI GPT-OSS 20B · Free',modelId:'openai/gpt-oss-20b:free',billingTier:'free'},
  {provider:'openrouter',label:'InclusionAI Ling 3.0 Tiny · Free',modelId:'inclusionai/ling-3.0-tiny:free',billingTier:'free'},
  {provider:'openrouter',label:'NVIDIA Nemotron 3 Nano 30B A3B · Free',modelId:'nvidia/nemotron-3-nano-30b-a3b:free',billingTier:'free'},
  {provider:'zai',label:'Z.AI GLM-4.7 Flash · $0/token',modelId:'glm-4.7-flash',billingTier:'free'},
  {provider:'zai',label:'Z.AI GLM-4.5 Flash · $0/token',modelId:'glm-4.5-flash',billingTier:'free'},
  {provider:'cloudflare',label:'Cloudflare Z.AI GLM-4.7 Flash · Free-plan quota',modelId:'@cf/zai-org/glm-4.7-flash',billingTier:'paid'},
  {provider:'cloudflare',label:'Cloudflare Google Gemma 4 26B · Free-plan quota',modelId:'@cf/google/gemma-4-26b-a4b-it',billingTier:'paid'},
  {provider:'cloudflare',label:'Cloudflare Qwen 3.8 27B · Free-plan quota',modelId:'@cf/qwen/qwen3.8-27b',billingTier:'paid'}
]
type AdminRecords = {
  subscriptions: Array<{id:number;tgId:number;planSlug:string;status:string;source:string;startsAt:number;endsAt:number;autoRenew:boolean;telegramChargeId:string|null}>;
  plans: Plan[];
  activationCodes: Array<{id:number;planSlug:string;boundTelegramId:number;purpose:string;status:string;expiresAt:number;redeemedAt:number|null;createdAt:number}>;
  payments: Array<{id:number;tgId:number;planSlug:string;amountStars:number;currency:string;status:string;recurring:boolean;telegramChargeId:string|null;createdAt:number}>;
};
type EmojiAsset = {id:number;customEmojiId:string;fallbackEmoji:string;label:string;stickerSetName:string|null;active:boolean;createdAt:number};
type FilePreview = { file: File; url: string; id: string };
type AIChatMessage = { role: 'user' | 'assistant'; content: string; modelId?: string; fallbackUsed?: boolean };
type ReminderRecord = { id:number; label:string; dueAt:number; timezone:string; status:'pending'|'sending'|'sent'|'cancelled'|'delivery_unknown'|string };

const copy = {
  en: {
    appTag:'Understand Every Prescription.', hello:'Clarity for every prescription.',
    sub:'A carefully designed workspace for prescription understanding and medication safety information.',
    home:'Home', assistant:'AI assistant', scan:'Prescriptions', calculator:'Dose calculator',
    clinical:'Drug safety center', notifications:'Notifications', reminders:'Reminders', premium:'Premium',
    profile:'My profile', admin:'Owner console', services:'Clinical workspace',
    privacyGate:'Before you continue', termsCheck:'I agree to the Terms of Service.',
    privacyCheck:'I have read the Privacy Notice.', continue:'Continue', privacy:'Privacy', terms:'Terms', safety:'Medical safety',
    scanCopy:'Choose a prescription image or PDF to preview it on this device. Secure upload, OCR, storage and medication matching are not connected yet. Do not send real patient records until the secure workflow is released.',
    drugCopy:'A licensed medication reference provider has not been connected. Drug interaction checks, alternatives, contraindications and live prices are therefore unavailable.',
    reminderCopy:'Organize your own reminders. Automatic Telegram delivery is currently disabled; RxORA is not a reliable or emergency medication alert service.',
    disabled:'Not connected yet', profileTitle:'Account & preferences', support:'Contact support',
    legalTitle:'Legal & safety center', legalHint:'Review the documents before you use paid or health-related features.',
    premiumTitle:'Choose your RxORA access', premiumHint:'Select a duration and review the price, availability and plan terms before continuing with Telegram Stars.',
    premiumKicker:'RXORA MEMBERSHIP', choosePlan:'Choose your plan', selectedPlanLabel:'Selected plan', planAvailability:'Availability', planTotal:'Total plan price', planOptions:'Available durations',
    planDetails:'Plan details', included:'What this plan includes', usageLimits:'Usage limits', usageLimitsUnavailable:'Specific usage quotas are not published in the current plan settings. We will show verified limits here when they are configured.',
    planTerms:'Terms and conditions', privacyDetails:'Privacy and data use', medicalDetails:'Medical safety', paymentDetails:'Payment and cancellation',
    planDescriptionUnavailable:'No additional plan description has been provided yet.', notConfigured:'Not available for purchase', configuredPlan:'Available for purchase', starsPaymentInfo:'Digital services in Telegram are paid for using Telegram Stars. The final price is shown above before you confirm.',

    pricePending:'Price to be announced', stars:'Stars', duration:'Duration', buy:'Continue with Stars',
    autoRenew:'Enable monthly automatic renewal', redeem:'I have an activation code',
    codePlaceholder:'Paste your single-use code here', paste:'Paste', activate:'Activate',
    subscription:'Current subscription', noSubscription:'No active Premium subscription.', cancelRenewal:'Cancel auto-renewal',
    renewalCancelled:'Auto-renewal has been cancelled. Access remains until the paid-through date.',
    expiry:'Expires', loading:'Loading…', error:'Something went wrong.',
    ownerTitle:'Owner control center', ownerHint:'Restricted to the configured owner Telegram ID. Support staff do not receive administrative access.',
    refresh:'Refresh data', plansTab:'Plans & pricing', paymentsTab:'Payments', codesTab:'Activation codes',
    emojiTab:'Premium emoji', operationsTab:'Overview', save:'Save changes', issueCode:'Issue single-use code',
    targetId:'Recipient Telegram ID', issuePlan:'Grant plan', codePurpose:'Grant purpose', validity:'Code validity (hours)', issue:'Generate code',
    codeGenerated:'Code generated — copy it now. It is not stored in readable form.', planPrice:'Price in Telegram Stars',
    planEnabled:'Plan enabled', recurring:'Allow monthly auto-renewal', monthly:'Monthly', halfYear:'Half-year', annual:'Annual', custom:'Custom',
    paid:'Paid', refund:'Refund Stars', used:'Used', issued:'Issued', active:'Active',
    emojiInbox:'Send one or more Premium custom emojis to @RxORAgent from the owner account. They are collected here.',
    emojiLimit:'Custom emoji can render in bot messages only when Telegram grants the bot the required sending rights. Standard fallback emoji are always retained.',
    legalOpen:'Open full document', back:'Back', deleteData:'Delete my application data',
    notice:'Informational assistance only — not diagnosis, prescribing or emergency care.',
    fullscreen:'Fullscreen', on:'On', off:'Off', noNotifications:'No notifications are available yet.', fullscreenUnsupported:'Fullscreen mode is not available in this Telegram version.', planNotReady:'This plan is not configured for purchase yet.',
    starsOnly:'Digital services purchased inside Telegram must be paid for using Telegram Stars.',
    supportCode:'Support-issued codes are for complimentary, beta, goodwill or service-recovery access. They are not an alternative payment method for digital services inside Telegram.',
    supportCodeCta:'No code? Request a support-issued activation code', supportCodeCtaHint:'We will prepare a message with your selected plan and Telegram account ID. Review it and send it yourself.', supportCodeCtaAction:'Contact support', supportCodeEligibility:'Support-issued codes are limited to complimentary, beta, goodwill or service-recovery access. They are not an alternative payment method for Telegram digital services.',
    camera:'Take a photo', upload:'Choose from device', localPreview:'Local preview only — nothing has been uploaded.',
    remove:'Remove', clear:'Clear selection', noFiles:'No files selected yet.',
    assistantHint:'RxORA AI chat is being prepared. The AI provider is not connected yet, so messages are not sent or answered.',
    assistantPlaceholder:'AI chat will be enabled after provider setup',
    calculatorHint:'Arithmetic only. Enter the dose already prescribed by a qualified clinician; RxORA does not choose a drug or recommend a dose.',
    actualWeight:'Measured weight (kg)', doseMode:'Prescribed dose type', perDose:'mg/kg per dose', perDay:'mg/kg per day',
    doseFactor:'Prescribed amount (mg/kg)', concentration:'Medicine concentration', strength:'Amount of medicine (mg)', volume:'In this volume (mL)',
    frequency:'Doses per day', maxDose:'Maximum per dose (mg) — optional', maxDay:'Maximum per day (mg) — optional',
    route:'Route (context only)', oral:'Oral', iv:'IV', im:'IM', calculation:'Calculation', calculate:'Calculate', doseMg:'Calculated amount per dose',
    doseMl:'Calculated volume per dose', totalDay:'Calculated total per day', formula:'Formula', noCalculation:'Enter valid positive values to calculate.',
    maxExceeded:'Entered maximum exceeded. Stop and verify the prescribed limits.', maxNotChecked:'No maximum limit was entered; maximum-dose safety has not been checked.',
    arithmeticWarning:'This is a mathematical conversion only. It does not confirm that the selected medicine, dose, route, interval or duration is clinically appropriate.',
    contextTitle:'Patient context (not automatically checked)', age:'Age', ageGroup:'Patient age group', newborn:'Newborn', infant:'Infant', child:'Child', adolescent:'Adolescent', adult:'Adult', elderly:'Older adult', years:'Years', months:'Months', pregnancy:'Pregnant', breastfeeding:'Breastfeeding',
    kidney:'Kidney disease', liver:'Liver disease', diabetes:'Diabetes', hypertension:'High blood pressure', heart:'Heart condition / rhythm problem', asthma:'Asthma', epilepsy:'Epilepsy / seizure disorder', immunocompromised:'Immunocompromised', allergy:'Known drug allergy', otherCondition:'Other relevant condition', contextHint:'These flags are for discussion with the treating professional. They are not yet matched against a validated interaction or contraindication database.',
    interactions:'Drug interactions', alternatives:'Alternatives', prices:'Medicine prices', warnings:'Warnings & precautions',
    clinicalUnavailable:'Not available until a verified drug-data provider and regional source are connected. No interaction, alternative or price result is generated from guesses.',
    notificationsHint:'No live notification feed is connected yet.', notificationsStatus:'Feed not connected', notificationsEmptyDetail:'Your inbox is currently empty. Supported account and service updates will appear here after the notification feed is connected.', notificationsNoSamples:'No sample or placeholder notifications are shown.', all:'All', unread:'Unread', safetyAlerts:'Safety', system:'System',
    settingsTitle:'Settings & navigation', settingsHint:'Manage your preferences and open every RxORA section from one place.', navigationSection:'Navigation', preferencesSection:'Preferences', supportSection:'Support & policies', noOptionsFound:'No options found', appearance:'Appearance', dark:'Dark', light:'Light', black:'Black', language:'Language',
    timezone:'Time zone', useDeviceTimeZone:'Use device time zone', timezoneSaved:'Time zone saved.', preferenceSaved:'Preferences saved.',
    showTelegramId:'Show my Telegram ID', hideTelegramId:'Hide my Telegram ID', copyTelegramId:'Copy ID', bootstrapFailed:'RxORA could not load your account. Check your connection and try again.', retry:'Retry',
    fullscreenFailed:'Telegram could not enter fullscreen. You can continue using the app normally.', filesMaxCount:'You can select up to 10 files.', duplicateFiles:'Duplicate files were skipped.', fileTypeUnsupported:'Only JPG, PNG, WEBP and PDF files are supported.',
    account:'Telegram account', openTelegram:'Open Telegram support', openWhatsapp:'WhatsApp support',
    copyCode:'Copy', fileLimit:'Select images or PDF documents. Review each file before any future upload.',
    reminderStatus:'Automatic delivery is disabled. Your saved entries are an organizer only.', reminderLabel:'Reminder title', reminderLabelHint:'Use a short, non-sensitive title. Do not enter patient identifiers or detailed medical information.', reminderDate:'Date and time', reminderCreate:'Save reminder', reminderRefresh:'Refresh', reminderLoading:'Loading reminders…', reminderEmpty:'No reminders saved yet.', reminderConsentTitle:'Optional health-data processing consent', reminderConsentCopy:'To save reminder entries, RxORA needs your explicit consent to process this health-related information. You can withdraw consent here. Avoid entering patient identifiers or sensitive clinical details.', reminderConsentRequired:'Grant the optional consent above before saving reminders.', reminderSaved:'Reminder saved to your organizer.', reminderCancelled:'Reminder cancelled.', reminderCancel:'Cancel', reminderPending:'Scheduled · delivery disabled', reminderSending:'Sending state', reminderSent:'Sent', reminderUnknown:'Delivery outcome unknown — do not assume it was delivered.', reminderCancelledStatus:'Cancelled', reminderTimezone:'Times use your device time zone', reminderInvalidDate:'Choose a valid future date and time.', reminderNoDelivery:'No Telegram alert will be sent while scheduled delivery remains disabled.', uploadSecure:'Secure upload is being prepared.', noPlans:'No plans are configured yet.',
  },
  ar: {
    appTag:'افهم كل وصفة طبية.', hello:'وضوح أكثر لفهم كل وصفة.',
    sub:'مساحة منظمة لفهم الوصفات ومعلومات سلامة الأدوية، مع توضيح حدود كل وظيفة.',
    home:'الرئيسية', assistant:'المساعد الذكي', scan:'الوصفات', calculator:'حاسبة الجرعات',
    clinical:'مركز سلامة الأدوية', notifications:'الإشعارات', reminders:'التذكيرات', premium:'الاشتراك',
    profile:'ملفي الشخصي', admin:'لوحة المالك', services:'الخدمات الطبية',
    privacyGate:'قبل المتابعة', termsCheck:'أوافق على شروط الاستخدام.',
    privacyCheck:'قرأت إشعار الخصوصية.', continue:'متابعة', privacy:'الخصوصية', terms:'الشروط', safety:'السلامة الطبية',
    scanCopy:'اختاري صورة وصفة أو ملف PDF لمعاينته على هذا الجهاز. الرفع الآمن وOCR والتخزين ومطابقة الأدوية غير مرتبطة بعد. لا ترسلي سجلات مرضى حقيقية قبل إطلاق المسار الآمن.',
    drugCopy:'لم يتم ربط مصدر دوائي مرخّص بعد؛ لذلك فحص التداخلات والبدائل وموانع الاستعمال والأسعار المباشرة غير متاحة حالياً.',
    reminderCopy:'نظّمي مواعيدك هنا. الإرسال التلقائي عبر Telegram معطّل حالياً؛ لا تعتمدي على RxORA كمنبّه دوائي مضمون أو لحالات الطوارئ.',
    disabled:'غير مرتبط حالياً', profileTitle:'الحساب والتفضيلات', support:'التواصل مع الدعم',
    legalTitle:'مركز الشروط والسلامة', legalHint:'راجعي الوثائق قبل استخدام الميزات المدفوعة أو الصحية.',
    premiumTitle:'اختاري اشتراك RxORA المناسب', premiumHint:'اختاري مدة الاشتراك وراجعي السعر والتوفر وشروط الخطة قبل المتابعة باستخدام Telegram Stars.',
    premiumKicker:'عضوية RXORA', choosePlan:'اختاري خطة الاشتراك', selectedPlanLabel:'الخطة المحددة', planAvailability:'حالة التوفر', planTotal:'السعر الإجمالي للخطة', planOptions:'مدد الاشتراك المتاحة',
    planDetails:'تفاصيل الاشتراك', included:'تفاصيل الخطة', usageLimits:'حدود الاستخدام', usageLimitsUnavailable:'لم تُحدد حصص استخدام دقيقة ضمن إعدادات الخطط الحالية. ستظهر الحدود المؤكدة هنا عند إعدادها.',
    planTerms:'الشروط والأحكام', privacyDetails:'الخصوصية واستخدام البيانات', medicalDetails:'السلامة الطبية', paymentDetails:'الدفع والإلغاء',
    planDescriptionUnavailable:'لا يوجد وصف إضافي لهذه الخطة حالياً.', notConfigured:'غير متاحة للشراء', configuredPlan:'متاحة للشراء', starsPaymentInfo:'تُدفع الخدمات الرقمية داخل Telegram باستخدام Telegram Stars. يظهر السعر النهائي أعلاه قبل تأكيد الدفع.',

    pricePending:'سيتم تحديد السعر لاحقاً', stars:'نجمة', duration:'المدة', buy:'المتابعة باستخدام Stars',
    autoRenew:'تفعيل التجديد التلقائي الشهري', redeem:'لدي كود تفعيل',
    codePlaceholder:'الصقي كود التفعيل لمرة واحدة هنا', paste:'لصق', activate:'تفعيل',
    subscription:'الاشتراك الحالي', noSubscription:'لا يوجد اشتراك Premium نشط.', cancelRenewal:'إلغاء التجديد التلقائي',
    renewalCancelled:'تم إلغاء التجديد التلقائي. يبقى الاشتراك فعالاً حتى نهاية المدة المدفوعة.',
    expiry:'ينتهي', loading:'جارٍ التحميل…', error:'حدث خطأ. حاولي مرة أخرى.',
    ownerTitle:'مركز تحكم المالك', ownerHint:'متاح فقط لمعرّف Telegram الموثق للمالك. حساب الدعم لا يمتلك صلاحيات الإدارة.',
    refresh:'تحديث البيانات', plansTab:'الخطط والأسعار', paymentsTab:'المدفوعات', codesTab:'أكواد التفعيل',
    emojiTab:'إيموجيات Premium', operationsTab:'نظرة عامة', save:'حفظ التعديلات', issueCode:'إنشاء كود لمرة واحدة',
    targetId:'Telegram ID للمستفيد', issuePlan:'خطة المنح', codePurpose:'سبب منح الكود', validity:'صلاحية الكود بالساعات', issue:'إنشاء الكود',
    codeGenerated:'تم إنشاء الكود — انسخيه الآن. لا يتم تخزينه بصيغته المقروءة.', planPrice:'السعر بنجوم Telegram',
    planEnabled:'تفعيل الخطة', recurring:'السماح بالتجديد التلقائي الشهري', monthly:'شهري', halfYear:'نصف سنوي', annual:'سنوي', custom:'مخصص',
    paid:'مدفوع', refund:'استرداد Stars', used:'مستخدم', issued:'صادر', active:'نشط',
    emojiInbox:'أرسلي إيموجيات Premium إلى @RxORAgent من حساب المالك. ستظهر هنا بعد استلامها.',
    emojiLimit:'يمكن للبوت عرض الإيموجيات المخصصة في رسائله عند توفر صلاحية Telegram المطلوبة. سنحتفظ دائماً برمز بديل عادي.',
    legalOpen:'فتح الوثيقة الكاملة', back:'رجوع', deleteData:'حذف بياناتي من RxORA',
    notice:'معلومات مساعدة فقط؛ لا يقدم تشخيصاً أو وصف علاج أو رعاية طارئة.',
    fullscreen:'ملء الشاشة', on:'مفعّل', off:'غير مفعّل', noNotifications:'لا توجد إشعارات متاحة حالياً.', fullscreenUnsupported:'ميزة ملء الشاشة غير مدعومة في إصدار تيليجرام الحالي.', planNotReady:'هذه الخطة غير جاهزة للبيع بعد.',
    starsOnly:'بيع الخدمات الرقمية داخل Telegram يجب أن يتم باستخدام Telegram Stars.',
    supportCode:'أكواد الدعم مخصصة للمنح المجانية أو التجريبية أو التعويضية. ليست وسيلة بديلة للدفع عن الخدمات الرقمية داخل Telegram.',
    supportCodeCta:'ما عندك كود؟ اضغط هنا لطلب كود دعم', supportCodeCtaHint:'سنجهّز رسالة تتضمن الخطة المحددة ومعرّف حساب Telegram الخاص بك. راجعها ثم أرسلها بنفسك.', supportCodeCtaAction:'التواصل مع الدعم', supportCodeEligibility:'أكواد الدعم مخصصة للمنح المجانية أو التجريبية أو التقديرية أو معالجة مشكلات الخدمة، وليست بديلاً عن دفع الخدمات الرقمية عبر Telegram Stars.',
    camera:'التقاط صورة', upload:'اختيار من الجهاز', localPreview:'معاينة محلية فقط — لم يتم رفع أي ملف.',
    remove:'إزالة', clear:'مسح الاختيار', noFiles:'لم يتم اختيار ملفات بعد.',
    assistantHint:'يجري إعداد محادثة RxORA AI. مزود الذكاء الاصطناعي غير مرتبط حالياً، لذلك لا يتم إرسال الرسائل أو توليد إجابات.',
    assistantPlaceholder:'سيتم تفعيل المحادثة بعد إعداد المزود',
    calculatorHint:'حساب رياضي فقط. أدخلي الجرعة الموصوفة مسبقاً من مختص؛ RxORA لا يختار الدواء ولا يوصي بجرعة.',
    actualWeight:'الوزن المقاس فعلياً (كغم)', doseMode:'نوع الجرعة الموصوفة', perDose:'ملغم/كغم لكل جرعة', perDay:'ملغم/كغم يومياً',
    doseFactor:'الكمية الموصوفة (ملغم/كغم)', concentration:'تركيز الدواء', strength:'كمية الدواء (ملغم)', volume:'في هذا الحجم (مل)',
    frequency:'عدد الجرعات يومياً', maxDose:'الحد الأقصى لكل جرعة (ملغم) — اختياري', maxDay:'الحد الأقصى يومياً (ملغم) — اختياري',
    route:'طريق الإعطاء (للسياق فقط)', oral:'فموي', iv:'وريدي', im:'عضلي', calculation:'الحساب', calculate:'احسبي', doseMg:'الكمية المحسوبة لكل جرعة',
    doseMl:'الحجم المحسوب لكل جرعة', totalDay:'المجموع المحسوب يومياً', formula:'المعادلة', noCalculation:'أدخلي قيماً موجبة وصحيحة لإجراء الحساب.',
    maxExceeded:'تم تجاوز الحد الأقصى المدخل. أوقفي الاستخدام وتحققي من حدود الوصفة.', maxNotChecked:'لم يتم إدخال حد أقصى؛ لم يتم فحص الجرعة القصوى.',
    arithmeticWarning:'هذا تحويل رياضي فقط، ولا يؤكد أن الدواء أو الجرعة أو الطريق أو الفاصل الزمني أو مدة العلاج مناسبة سريرياً.',
    contextTitle:'سياق المريض (غير مفحوص آلياً)', age:'العمر', ageGroup:'الفئة العمرية للمريض', newborn:'حديث الولادة', infant:'رضيع', child:'طفل', adolescent:'مراهق', adult:'بالغ', elderly:'كبير بالعمر', years:'سنوات', months:'أشهر', pregnancy:'حامل', breastfeeding:'مرضع',
    kidney:'مرض كلوي', liver:'مرض كبدي', diabetes:'سكري', hypertension:'ارتفاع ضغط الدم', heart:'مرض قلبي / اضطراب نظم', asthma:'ربو', epilepsy:'صرع / اختلاجات', immunocompromised:'ضعف المناعة', allergy:'حساسية دوائية معروفة', otherCondition:'حالة مرضية أخرى مهمة', contextHint:'هذه العلامات لتوضيح الحالة للمختص فقط. لا تتم مطابقتها بعد مع قاعدة موثقة للتداخلات أو موانع الاستعمال.',
    interactions:'التداخلات الدوائية', alternatives:'الأدوية البديلة', prices:'أسعار الأدوية', warnings:'التحذيرات والاحتياطات',
    clinicalUnavailable:'غير متاحة إلى أن يتم ربط مصدر دوائي موثوق ومصدر أسعار حسب البلد. لن يتم إنشاء نتيجة تداخل أو بديل أو سعر بالتخمين.',
    notificationsHint:'لا يوجد مصدر إشعارات مباشر مرتبط حالياً.', notificationsStatus:'مصدر الإشعارات غير مرتبط', notificationsEmptyDetail:'صندوق الوارد فارغ حالياً. ستظهر تحديثات الحساب والخدمة المدعومة هنا بعد ربط مصدر الإشعارات.', notificationsNoSamples:'لا نعرض إشعارات تجريبية أو وهمية.', all:'الكل', unread:'غير المقروء', safetyAlerts:'السلامة', system:'النظام',
    settingsTitle:'الإعدادات والتنقل', settingsHint:'أديري تفضيلاتك وافتحي جميع أقسام RxORA من مكان واحد.', navigationSection:'التنقل', preferencesSection:'التفضيلات', supportSection:'الدعم والسياسات', noOptionsFound:'لا توجد نتائج', appearance:'المظهر', dark:'داكن', light:'فاتح', black:'أسود', language:'اللغة',
    timezone:'المنطقة الزمنية', useDeviceTimeZone:'استخدام منطقة الجهاز', timezoneSaved:'تم حفظ المنطقة الزمنية.', preferenceSaved:'تم حفظ التفضيلات.',
    showTelegramId:'إظهار معرّف Telegram', hideTelegramId:'إخفاء معرّف Telegram', copyTelegramId:'نسخ المعرّف', bootstrapFailed:'تعذر تحميل حساب RxORA. تحققي من الاتصال وحاولي مرة أخرى.', retry:'إعادة المحاولة',
    fullscreenFailed:'تعذر على Telegram تفعيل ملء الشاشة. يمكنك متابعة استخدام التطبيق بصورة طبيعية.', filesMaxCount:'يمكن اختيار 10 ملفات كحد أقصى.', duplicateFiles:'تم تجاهل الملفات المكررة.', fileTypeUnsupported:'الأنواع المدعومة فقط JPG وPNG وWEBP وPDF.',
    account:'حساب Telegram', openTelegram:'الدعم عبر Telegram', openWhatsapp:'الدعم عبر WhatsApp',
    copyCode:'نسخ', fileLimit:'اختاري صوراً أو ملفات PDF. راجعي كل ملف قبل أي رفع مستقبلي.',
    reminderStatus:'الإرسال التلقائي معطّل. المواعيد المحفوظة منظّم شخصي فقط.', reminderLabel:'عنوان التذكير', reminderLabelHint:'اكتبي عنواناً مختصراً وغير حساس. لا تدخلي أسماء المرضى أو تفاصيلهم الطبية.', reminderDate:'التاريخ والوقت', reminderCreate:'حفظ التذكير', reminderRefresh:'تحديث', reminderLoading:'جارٍ تحميل التذكيرات…', reminderEmpty:'لا توجد تذكيرات محفوظة بعد.', reminderConsentTitle:'موافقة اختيارية على معالجة البيانات الصحية', reminderConsentCopy:'لحفظ التذكيرات، نحتاج موافقتك الصريحة على معالجة هذه المعلومات الصحية. يمكنك سحب الموافقة من هنا. تجنبي إدخال بيانات تعريف المرضى أو التفاصيل السريرية الحساسة.', reminderConsentRequired:'امنحي الموافقة الاختيارية أعلاه قبل حفظ التذكيرات.', reminderSaved:'تم حفظ التذكير في المنظّم.', reminderCancelled:'تم إلغاء التذكير.', reminderCancel:'إلغاء', reminderPending:'مجدول · الإرسال معطّل', reminderSending:'قيد الإرسال', reminderSent:'تم الإرسال', reminderUnknown:'نتيجة الإرسال غير مؤكدة — لا تفترضي أنه وصل.', reminderCancelledStatus:'ملغى', reminderTimezone:'الأوقات حسب المنطقة الزمنية لجهازك', reminderInvalidDate:'اختاري تاريخاً ووقتاً مستقبليين صحيحين.', reminderNoDelivery:'لن يُرسل تنبيه Telegram ما دام الإرسال المجدول معطّلاً.', uploadSecure:'يجري إعداد الرفع الآمن.', noPlans:'لا توجد خطط مهيأة بعد.',
  }
};

function formatDate(unix:number, lang:Lang, timezone?:string) {
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar' : 'en', {dateStyle:'medium', ...(timezone ? {timeZone:timezone} : {})}).format(new Date(unix * 1000));
  } catch {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar' : 'en', {dateStyle:'medium'}).format(new Date(unix * 1000));
  }
}

function getDeviceTimeZone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; }
  catch { return 'UTC'; }
}

function toLocalDateTimeInput(timestamp:number) {
  const date = new Date(timestamp);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0,16);
}

function formatReminderDateTime(unix:number, timezone:string, lang:Lang) {
  const date = new Date(unix * 1000);
  if (!Number.isFinite(date.getTime())) return lang === 'ar' ? 'تاريخ غير صالح' : 'Invalid date';
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar' : 'en', {dateStyle:'medium',timeStyle:'short',timeZone:timezone || 'UTC'}).format(date);
  } catch {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar' : 'en', {dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}).format(date);
  }
}
function planName(plan:Plan, lang:Lang) { return lang === 'ar' ? plan.nameAr : plan.nameEn; }

function createLocalPreviewProfile(language: Lang, timezone: string): Profile {
  return {
    telegramId: 0, firstName: language === 'ar' ? 'مستخدم تجريبي' : 'Demo User',
    username: 'local-preview', language, timezone, policyVersion: 'local-preview-only',
    privacyAcknowledged: true, termsAcknowledged: true, healthProcessingGranted: false,
    isOwner: false, botUsername: 'RxORAgent', supportUsername: 'Farmosia',
    supportUrl: 'https://t.me/Farmosia', whatsappNumber: '9647806412684',
    whatsappUrl: 'https://wa.me/9647806412684', photoUrl: null, botOwnerHasPremium: false,
    subscription: null
  };
}

function createLocalPreviewBilling(): Billing {
  const unavailable = (slug: string, durationValue: number, durationUnit: 'month' | 'day'): Plan => ({
    slug, nameEn: slug === 'monthly' ? 'Monthly Preview' : slug === 'half-year' ? 'Half-year Preview' : 'Annual Preview',
    nameAr: slug === 'monthly' ? 'معاينة شهرية' : slug === 'half-year' ? 'معاينة نصف سنوية' : 'معاينة سنوية',
    descriptionEn: 'Preview content only. Purchasing is disabled in local demo mode.',
    descriptionAr: 'محتوى للمعاينة فقط. الشراء معطّل في وضع التجربة المحلية.',
    durationUnit, durationValue, priceStars: null, active: false, allowRecurring: false, configured: false
  });
  return { plans: [unavailable('monthly', 1, 'month'), unavailable('half-year', 6, 'month'), unavailable('annual', 12, 'month')], subscription: null, isOwner: false, pricesPending: true };
}

export default function App() {
  const [lang,setLang] = useState<Lang>('en');
  const [theme,setTheme] = useState<Theme>('dark');
  const [page,setPage] = useState<Page>(() => getInitialPage(window.location.search));
  const [profile,setProfile] = useState<Profile|null>(null);
  const [bootstrapError,setBootstrapError] = useState('');
  const [demoMode,setDemoMode] = useState(false);
  const [deletionComplete,setDeletionComplete] = useState(false);
  const [avatarFailed,setAvatarFailed] = useState(false);
  const [showTelegramId,setShowTelegramId] = useState(false);
  const [isTelegramFullscreen,setIsTelegramFullscreen] = useState(false);
  const [billing,setBilling] = useState<Billing|null>(null);
  const [adminStats,setAdminStats] = useState<AdminOverview|null>(null);
  const [adminRecords,setAdminRecords] = useState<AdminRecords|null>(null);
  const [emojiAssets,setEmojiAssets] = useState<EmojiAsset[]>([]);
  const [selectedPlan,setSelectedPlan] = useState('');
  const [autoRenew,setAutoRenew] = useState(false);
  const [privacyChecked,setPrivacyChecked] = useState(false);
  const [termsChecked,setTermsChecked] = useState(false);
  const [redeemCode,setRedeemCode] = useState('');
  const [showRedeem,setShowRedeem] = useState(false);
  const [targetId,setTargetId] = useState('');
  const [issuePlanSlug,setIssuePlanSlug] = useState('monthly');
  const [validHours,setValidHours] = useState('168');
  const [purpose,setPurpose] = useState('complimentary');
  const [issuedCode,setIssuedCode] = useState('');
  const [working,setWorking] = useState(false);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [ownerTab,setOwnerTab] = useState<'operations'|'plans'|'payments'|'codes'|'emoji'|'ai'>('operations');
  const [aiModels,setAiModels] = useState<AIModelSummary[]>([]);
  const [providerConnections,setProviderConnections] = useState<ProviderConnectionSummary[]>([]);
  const [openRouterApiKey,setOpenRouterApiKey] = useState('');
  const [openRouterConnectionId,setOpenRouterConnectionId] = useState('');
  const [togetherApiKey,setTogetherApiKey] = useState('');
  const [togetherConnectionId,setTogetherConnectionId] = useState('');
  const [cloudflareApiKey,setCloudflareApiKey] = useState('');
  const [cloudflareAccountId,setCloudflareAccountId] = useState('');
  const [cloudflareConnectionId,setCloudflareConnectionId] = useState('');
  const [providerDirectory,setProviderDirectory] = useState<ProviderDirectoryEntry[]>([]);
  const [providerDirectorySources,setProviderDirectorySources] = useState<ProviderDirectorySource[]>([]);
  const [providerDirectorySearch,setProviderDirectorySearch] = useState('');
  const [catalogSyncResult,setCatalogSyncResult] = useState('');
  const [togetherCatalogSyncResult,setTogetherCatalogSyncResult] = useState('');
  const [aiGatewayStatus,setAiGatewayStatus] = useState<'unknown'|'online'|'offline'>('unknown');
  const [aiGatewayError,setAiGatewayError] = useState('');
  const [aiGatewayNotice,setAiGatewayNotice] = useState('');
  const [aiBusy,setAiBusy] = useState(false);
  const [allowPaidModels,setAllowPaidModels] = useState(false);
  const [allowPaidFallbacks,setAllowPaidFallbacks] = useState(false);
  const [allowPremiumModels,setAllowPremiumModels] = useState(false);
  const [aiBillingTier,setAiBillingTier] = useState<'free'|'paid'>('paid');
  const [aiAccessTier,setAiAccessTier] = useState<'free'|'premium'>('premium');
  const [chatMessages,setChatMessages] = useState<AIChatMessage[]>([]);
  const [chatInput,setChatInput] = useState('');
  const [chatBusy,setChatBusy] = useState(false);
  const [chatConsent,setChatConsent] = useState(false);
  const [chatError,setChatError] = useState('');
  const [aiProvider,setAiProvider] = useState<AIProviderId>('openrouter');
  const [aiModelLabel,setAiModelLabel] = useState('OpenRouter Free');
  const [aiModelId,setAiModelId] = useState('openrouter/free');
  const [selectedFiles,setSelectedFiles] = useState<File[]>([]);
  const [filePreviews,setFilePreviews] = useState<FilePreview[]>([]);
  const [calculationHistory,setCalculationHistory] = useState<CalculationHistoryEntry[]>([]);
  const [reminders,setReminders] = useState<ReminderRecord[]>([]);
  const [reminderLabel,setReminderLabel] = useState('');
  const [reminderDateTime,setReminderDateTime] = useState('');
  const [remindersLoading,setRemindersLoading] = useState(false);
  const [reminderSaving,setReminderSaving] = useState(false);
  const [reminderActionId,setReminderActionId] = useState<number|null>(null);
  const [reminderConsentBusy,setReminderConsentBusy] = useState(false);
  const imagePickerRef=useRef<HTMLInputElement>(null);
  const cameraPickerRef=useRef<HTMLInputElement>(null);
  const bootstrapStarted=useRef(false);

  const t = copy[lang];
  const rtl = lang === 'ar';
  const tg = telegramApp();
  const localPreviewRuntime = isLocalPreviewRuntime(tg);
  const isOwner = Boolean(profile?.isOwner);
  // Profile details come from getProfile, which reads Telegram's server-verified initData.
  // Do not trust initDataUnsafe for account identity or image URLs.
  const avatarUrl = profile?.photoUrl || '';
  const showAvatar = Boolean(avatarUrl && !avatarFailed);
  const SUPPORT_USERNAME = String(profile?.supportUsername || 'Farmosia').replace(/^@/, '');
  const TELEGRAM_SUPPORT_URL = profile?.supportUrl || `https://t.me/${SUPPORT_USERNAME}`;
  const WHATSAPP_NUMBER = String(profile?.whatsappNumber || '9647806412684').replace(/\D/g, '');
  const WHATSAPP_URL = profile?.whatsappUrl || `https://wa.me/${WHATSAPP_NUMBER}`;
  const deviceTimeZone = getDeviceTimeZone();
  const timezoneOptions = useMemo(() => {
    const fallback = [
      'UTC','Europe/Berlin','Europe/London','Europe/Paris','Europe/Istanbul','Asia/Baghdad','Asia/Riyadh','Asia/Dubai','Asia/Kuwait',
      'Asia/Amman','Asia/Beirut','Asia/Kolkata','Asia/Karachi','Asia/Dhaka','Asia/Tokyo','Asia/Shanghai','Asia/Singapore',
      'Australia/Sydney','America/New_York','America/Chicago','America/Denver','America/Los_Angeles','America/Toronto','America/Sao_Paulo'
    ];
    let supported = fallback;
    try {
      const available = (Intl as unknown as {supportedValuesOf?: (key:'timeZone') => string[]}).supportedValuesOf?.('timeZone');
      if (Array.isArray(available) && available.length) supported = available;
    } catch { /* Older Android WebViews may not implement this optional API consistently. */ }
    return [...new Set([profile?.timezone || 'UTC', deviceTimeZone, ...supported])].sort((a,b)=>a==='UTC'?-1:b==='UTC'?1:a.localeCompare(b));
  },[profile?.timezone,deviceTimeZone]);
  useEffect(() => { setAvatarFailed(false); }, [avatarUrl]);
  const displayName = profile?.firstName || (rtl?'مستخدم Telegram':'Telegram user');
  const username = profile?.username || '';

  const refreshCore = useCallback(async () => {
    if (localPreviewRuntime) return;
    const p = await callEndpoint<Profile>('getProfile');
    setProfile(p);
    setLang(p.language === 'ar' ? 'ar' : 'en');
    localStorage.setItem('rxora.language', p.language === 'ar' ? 'ar' : 'en');
    const b = await callEndpoint<Billing>('getBillingCatalog');
    setBilling(b);
    setSelectedPlan((current) => current || b.plans[0]?.slug || '');
  }, [localPreviewRuntime]);

  async function saveUserPreference(input:{language?:Lang;timezone?:string}) {
    if (localPreviewRuntime) {
      setProfile(current => current ? { ...current, ...(input.language ? { language: input.language, firstName: input.language === 'ar' ? 'مستخدم تجريبي' : 'Demo User' } : {}), ...(input.timezone ? { timezone: input.timezone } : {}) } : current);
      if (input.language) { setLang(input.language); localStorage.setItem('rxora.language', input.language); setNotice(input.language === 'ar' ? 'تم تغيير اللغة في المعاينة المحلية.' : 'Language changed in local preview.'); }
      if (input.timezone) setNotice((input.language === 'ar' || (!input.language && lang === 'ar')) ? 'تم تغيير المنطقة الزمنية في المعاينة.' : 'Time zone changed in preview.');
      return true;
    }
    try {
      const result = await callEndpoint<{ok:boolean;language:Lang;timezone:string}>('savePreferences', input);
      setProfile(current => current ? {...current, language:result.language, timezone:result.timezone} : current);
      if (input.language) {
        setLang(result.language);
        localStorage.setItem('rxora.language', result.language);
        setNotice(result.language === 'ar' ? 'تم حفظ اللغة.' : 'Language preference saved.');
      }
      if (input.timezone) setNotice((input.language === 'ar' || (!input.language && lang === 'ar')) ? t.timezoneSaved : 'Time zone saved.');
      return true;
    } catch (e:any) {
      setError(e.message || t.error);
      return false;
    }
  }

  function changeLanguage(next:Lang) {
    if (next === lang) return;
    void saveUserPreference({language:next});
  }

  function changeTimeZone(next:string) {
    if (!next || next === profile?.timezone) return;
    void saveUserPreference({timezone:next});
  }

  async function copyMyTelegramId() {
    if (!profile?.telegramId) return;
    try {
      await navigator.clipboard.writeText(String(profile.telegramId));
      setShowTelegramId(true);
      setNotice(rtl ? 'تم نسخ معرّف Telegram الخاص بك.' : 'Your Telegram ID was copied.');
    } catch {
      setShowTelegramId(true);
      setNotice(rtl ? `معرّفك: ${profile.telegramId}` : `Your Telegram ID: ${profile.telegramId}`);
    }
  }

  function useDeviceTimeZone() {
    changeTimeZone(deviceTimeZone);
  }

  async function retryBootstrap() {
    if (localPreviewRuntime) {
      const language = localStorage.getItem('rxora.language') === 'ar' ? 'ar' : 'en';
      setDemoMode(true); setProfile(createLocalPreviewProfile(language, getDeviceTimeZone()));
      setBilling(createLocalPreviewBilling()); setLang(language); setBootstrapError(''); setLoading(false);
      return;
    }
    setLoading(true);
    setBootstrapError('');
    setError('');
    try { await refreshCore(); }
    catch (e:any) { setBootstrapError(e.message || t.bootstrapFailed); setError(e.message || t.bootstrapFailed); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    const savedLang=localStorage.getItem('rxora.language');
    const savedTheme=localStorage.getItem('rxora.theme');
    if (savedLang==='ar'||savedLang==='en') setLang(savedLang);
    if (savedTheme==='dark'||savedTheme==='light'||savedTheme==='black') setTheme(savedTheme);
  },[]);

  useEffect(() => {
    document.documentElement.dataset.theme=theme;
    document.documentElement.lang=lang;
    document.documentElement.dir=rtl?'rtl':'ltr';
    localStorage.setItem('rxora.theme',theme);
    localStorage.setItem('rxora.language',lang);
    const chrome = theme==='black'
      ? {header:'#000000',background:'#000000',bottom:'#050505'}
      : theme==='dark'
        ? {header:'#071225',background:'#071225',bottom:'#0B1630'}
        : {header:'#F8FAFC',background:'#F4F8FF',bottom:'#FFFFFF'};
    tg?.setHeaderColor?.(chrome.header);
    tg?.setBackgroundColor?.(chrome.background);
    tg?.setBottomBarColor?.(chrome.bottom);
  },[theme,lang,rtl,tg]);

  useEffect(() => {
    if (bootstrapStarted.current) return;
    bootstrapStarted.current = true;
    if (localPreviewRuntime) {
      const language = localStorage.getItem('rxora.language') === 'ar' ? 'ar' : 'en';
      setDemoMode(true);
      setProfile(createLocalPreviewProfile(language, getDeviceTimeZone()));
      const previewBilling = createLocalPreviewBilling();
      setBilling(previewBilling);
      setSelectedPlan(previewBilling.plans[0]?.slug || '');
      setLang(language);
      setNotice(language === 'ar' ? 'أنت الآن في وضع المعاينة المحلية. لا توجد اتصالات بحسابات أو خدمات حقيقية.' : 'Local preview mode is active. No real account or service is connected.');
      setLoading(false);
      return;
    }
    tg?.ready();
    tg?.expand();
    tg?.enableVerticalSwipes?.();
    refreshCore()
      .then(() => setBootstrapError(''))
      .catch((e:any) => { setBootstrapError(e.message || t.bootstrapFailed); setError(e.message || t.bootstrapFailed); })
      .finally(() => setLoading(false));
  },[]);

  useEffect(() => {
    if (!tg?.onEvent) { setIsTelegramFullscreen(Boolean(tg?.isFullscreen)); return; }
    const onFullscreenChanged = () => setIsTelegramFullscreen(Boolean(tg.isFullscreen));
    const onFullscreenFailed = () => setNotice(t.fullscreenFailed);
    tg.onEvent('fullscreenChanged', onFullscreenChanged);
    tg.onEvent('fullscreenFailed', onFullscreenFailed);
    onFullscreenChanged();
    return () => {
      tg.offEvent?.('fullscreenChanged', onFullscreenChanged);
      tg.offEvent?.('fullscreenFailed', onFullscreenFailed);
    };
  },[tg,lang]);

  useEffect(() => {
    if (page !== 'schedule' || localPreviewRuntime) return;
    let active = true;
    setRemindersLoading(true);
    callEndpoint<ReminderRecord[]>('listReminders')
      .then(items => { if (active) setReminders(Array.isArray(items) ? items : []); })
      .catch((e:any) => { if (active) setError(e?.message || t.error); })
      .finally(() => { if (active) setRemindersLoading(false); });
    return () => { active = false; };
  }, [page, localPreviewRuntime]);

  useEffect(() => {
    const next=selectedFiles.map((file,index)=>({file,url:URL.createObjectURL(file),id:`${file.name}-${file.lastModified}-${index}`}));
    setFilePreviews(next);
    return ()=>next.forEach(item=>URL.revokeObjectURL(item.url));
  },[selectedFiles]);

  useEffect(() => {
    if (!tg?.BackButton) return;
    const onBack = () => {
      setPage('home');
    };
    if (page !== 'home') { tg.BackButton.show(); tg.BackButton.onClick(onBack); }
    else tg.BackButton.hide();
    return () => tg.BackButton?.offClick(onBack);
  },[page]);

  async function buySelectedPlan() {
    if (localPreviewRuntime) { setNotice(rtl ? 'الدفع معطّل في المعاينة المحلية.' : 'Payments are disabled in local preview.'); return; }
    const plan=billing?.plans.find(p=>p.slug===selectedPlan);
    if(!plan?.active||!plan.configured){setError(t.planNotReady);return;}
    setWorking(true);setError('');
    try{
      const result=await callEndpoint<{invoiceUrl:string}>('createStarsInvoice',{planSlug:plan.slug,autoRenew:autoRenew&&plan.allowRecurring});
      if(tg?.openInvoice){
        tg.openInvoice(result.invoiceUrl,(status)=>{
          if(status==='paid'){
            tg.HapticFeedback?.notificationOccurred('success');
            void refreshCore();
            setNotice(rtl?'تم استلام حالة الدفع، جارٍ تحديث اشتراكك.':'Payment completed. Refreshing your subscription.');
          }else if(status==='failed') setError(rtl?'تعذر إكمال الدفع.':'Payment was not completed.');
        });
      }else tg?.openLink?.(result.invoiceUrl);
    }catch(e:any){setError(e.message||t.error);}
    finally{setWorking(false);}
  }

  useEffect(()=>{
    const bottom=tg?.MainButton;
    if(!bottom)return;
    const plan=billing?.plans.find(p=>p.slug===selectedPlan);
    const visible=page==='premium'&&Boolean(plan?.active&&plan.configured);
    const onClick=()=>{void buySelectedPlan();};
    if(visible&&plan){
      bottom.setText(rtl?`المتابعة · ${plan.priceStars} نجمة`:`Continue · ${plan.priceStars} Stars`);
      if(tg?.isVersionAtLeast?.('9.5')&&profile?.botOwnerHasPremium&&profile?.premiumEmojiId)bottom.iconCustomEmojiId=profile.premiumEmojiId;
      if(tg?.isVersionAtLeast?.('7.10'))bottom.hasShineEffect=true;
      bottom.show().enable().onClick(onClick);
    }else bottom.offClick(onClick).hide();
    return()=>{ bottom.offClick(onClick).hide(); };
  },[page,selectedPlan,billing,autoRenew,lang,profile?.premiumEmojiId]);

  function tap(){tg?.HapticFeedback?.selectionChanged();}
  function navigate(next:Page){tap();setPage(next);setError('');setNotice('');}
  async function refreshReminders() {
    if (localPreviewRuntime) { setReminders([]); return; }
    setRemindersLoading(true);
    try {
      const items = await callEndpoint<ReminderRecord[]>('listReminders');
      setReminders(Array.isArray(items) ? items : []);
    } catch (e:any) {
      setError(e?.message || t.error);
    } finally {
      setRemindersLoading(false);
    }
  }
  async function updateReminderConsent(granted:boolean) {
    if (localPreviewRuntime || !profile) return;
    setError('');
    setReminderConsentBusy(true);
    try {
      await callEndpoint('saveConsent', {
        consentType:'health_data_processing',
        granted,
        policyVersion:profile.policyVersion
      });
      setProfile(current => current ? {...current,healthProcessingGranted:granted} : current);
      setNotice(lang === 'ar'
        ? (granted ? 'تم تسجيل موافقتك الاختيارية.' : 'تم سحب موافقتك. لن تتمكني من حفظ تذكيرات جديدة.')
        : (granted ? 'Your optional consent has been recorded.' : 'Your consent has been withdrawn. New reminders can no longer be saved.'));
    } catch (e:any) {
      setError(e?.message || t.error);
    } finally {
      setReminderConsentBusy(false);
    }
  }
  async function createReminder(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (localPreviewRuntime) { setError(lang === 'ar' ? 'الحفظ غير متاح في المعاينة المحلية.' : 'Saving is unavailable in local preview.'); return; }
    if (!profile?.healthProcessingGranted) { setError(t.reminderConsentRequired); return; }
    const label = reminderLabel.trim();
    const dueAt = Math.floor(new Date(reminderDateTime).getTime() / 1000);
    const now = Math.floor(Date.now() / 1000);
    if (!label || label.length > 120 || !Number.isSafeInteger(dueAt) || dueAt <= now || dueAt > now + 90 * 86400) {
      setError(t.reminderInvalidDate);
      return;
    }
    setError('');
    setReminderSaving(true);
    try {
      await callEndpoint<{ok:boolean;reminderId:number}>('createReminder', {
        label,
        dueAt,
        timezone:deviceTimeZone
      });
      setReminderLabel('');
      setReminderDateTime('');
      setNotice(t.reminderSaved);
      await refreshReminders();
    } catch (e:any) {
      setError(e?.message || t.error);
    } finally {
      setReminderSaving(false);
    }
  }
  async function cancelReminder(id:number) {
    if (localPreviewRuntime || !Number.isSafeInteger(id) || id <= 0) return;
    setError('');
    setReminderActionId(id);
    try {
      await callEndpoint('cancelMyReminder',{id});
      setReminders(current => current.map(item => item.id === id ? {...item,status:'cancelled'} : item));
      setNotice(t.reminderCancelled);
    } catch (e:any) {
      setError(e?.message || t.error);
      await refreshReminders();
    } finally {
      setReminderActionId(null);
    }
  }
  function toggleTelegramFullscreen(){
    if(!tg?.isVersionAtLeast?.('8.0') || (!tg.requestFullscreen && !tg.exitFullscreen)){setNotice(t.fullscreenUnsupported);return;}
    if(isTelegramFullscreen){tg.exitFullscreen?.();}else{tg.requestFullscreen?.();}
  }
  function selectFiles(files:FileList|null){
    if(!files || files.length === 0)return;
    const picked=Array.from(files);
    const maxBytes=20*1024*1024;
    const allowedByExtension = /\.(jpe?g|png|webp|pdf)$/i;
    const isAllowed = (file:File) => {
      const mimeAllowed=['image/jpeg','image/png','image/webp','application/pdf'].includes(file.type);
      const genericMime = !file.type || file.type === 'application/octet-stream' || file.type === 'binary/octet-stream';
      return mimeAllowed || (genericMime && allowedByExtension.test(file.name));
    };
    const emptyFiles=picked.filter(file=>file.size===0);
    const overSize=picked.filter(file=>file.size>maxBytes);
    const supported=picked.filter(file=>file.size>0 && file.size<=maxBytes && isAllowed(file));
    const unsupported=picked.filter(file=>file.size>0 && file.size<=maxBytes && !isAllowed(file));
    const signatures=new Set(selectedFiles.map(file=>`${file.name}:${file.size}:${file.lastModified}`));
    const unique=supported.filter(file=>{
      const key=`${file.name}:${file.size}:${file.lastModified}`;
      if(signatures.has(key))return false;
      signatures.add(key);
      return true;
    });
    const duplicateCount=supported.length-unique.length;
    const available=Math.max(0,10-selectedFiles.length);
    const accepted=unique.slice(0,available);
    const overflow=Math.max(0,unique.length-accepted.length);
    if(accepted.length){
      setSelectedFiles(current=>[...current,...accepted]);
      navigate('scan');
    }
    const errors:string[]=[];
    if(emptyFiles.length)errors.push(rtl?'بعض الملفات فارغة أو تالفة.':'Some files are empty or unreadable.');
    if(overSize.length)errors.push(rtl?'بعض الملفات أكبر من 20 ميغابايت.':'Some files exceed 20 MB.');
    if(unsupported.length)errors.push(rtl?t.fileTypeUnsupported:'Unsupported file type.');
    if(duplicateCount)errors.push(rtl?t.duplicateFiles:'Duplicate files were skipped.');
    if(overflow)errors.push(rtl?t.filesMaxCount:'The 10-file selection limit was reached.');
    if(errors.length)setError(errors.join(' '));
  }
  function removeFile(id:string){const target=filePreviews.find(x=>x.id===id);if(target)setSelectedFiles(current=>current.filter(f=>f!==target.file));}
  async function pasteCode(){
    try{const value=await navigator.clipboard.readText();if(value)setRedeemCode(value.trim());}
    catch{setNotice(rtl?'تعذر الوصول إلى الحافظة. الصقي الكود يدوياً.':'Clipboard access was unavailable. Paste the code manually.');}
  }
  async function savePolicies(){
    if(!privacyChecked||!termsChecked||!profile)return;
    if(localPreviewRuntime){setProfile(current=>current?{...current,termsAcknowledged:true,privacyAcknowledged:true}:current);setNotice(rtl?'تم حفظ الإقرار محلياً فقط.':'Acknowledgement saved locally only.');return;}
    setWorking(true);setError('');
    try{
      await callEndpoint('saveConsent',{consentType:'terms_ack',granted:true,policyVersion:profile.policyVersion});
      await callEndpoint('saveConsent',{consentType:'privacy_ack',granted:true,policyVersion:profile.policyVersion});
      await refreshCore();setNotice(rtl?'تم حفظ موافقتك على الشروط والخصوصية.':'Your Terms and Privacy acknowledgements have been saved.');
    }catch(e:any){setError(e.message||t.error);}finally{setWorking(false);}
  }
  async function redeem(){
    if(localPreviewRuntime){setNotice(rtl?'تفعيل الأكواد غير متاح في المعاينة.':'Code redemption is unavailable in preview.');return;}
    if(!redeemCode.trim())return;
    setWorking(true);setError('');setNotice('');
    try{
      const result=await callEndpoint<{ok:boolean;endsAt:number}>('redeemActivationCode',{code:redeemCode.trim()});
      setNotice(`${rtl?'تم التفعيل حتى':'Activated until'} ${formatDate(result.endsAt,lang,profile?.timezone)}`);
      setRedeemCode('');await refreshCore();
    }catch(e:any){setError(e.message||t.error);}finally{setWorking(false);}
  }
  async function cancelAutoRenew(){
    if(localPreviewRuntime){setNotice(rtl?'إدارة الاشتراكات معطّلة في المعاينة.':'Subscription management is disabled in preview.');return;}
    const prompt=rtl?'سيتم إيقاف التجديد التلقائي فقط مع بقاء الوصول حتى نهاية المدة المدفوعة. متابعة؟':'Only future automatic renewal will be stopped. Your current paid access remains until expiry. Continue?';
    const confirmed=tg?.showConfirm?await new Promise<boolean>(resolve=>tg.showConfirm!(prompt,resolve)):confirm(prompt);
    if(!confirmed)return;
    setWorking(true);setError('');
    try{await callEndpoint('cancelMyAutoRenew');setNotice(t.renewalCancelled);await refreshCore();}
    catch(e:any){setError(e.message||t.error);}finally{setWorking(false);}
  }
  async function deleteData(){
    if(localPreviewRuntime){setNotice(rtl?'لا توجد بيانات حساب حقيقية لحذفها في المعاينة.':'No real account data exists to delete in local preview.');return;}
    const prompt=rtl?'سيتم معالجة حذف بيانات التطبيق وفق سياسة الاحتفاظ، وقد تبقى سجلات الدفع اللازمة قانونياً. متابعة؟':'Your app data will be processed for deletion under the retention policy. Some legally required payment records may remain. Continue?';
    const confirmed=tg?.showConfirm?await new Promise<boolean>(resolve=>tg.showConfirm!(prompt,resolve)):confirm(prompt);
    if(!confirmed)return;
    setWorking(true);setError('');
    try{await callEndpoint('deleteMyData');setDeletionComplete(true);setProfile(null);setNotice(rtl?'تم إرسال طلب حذف بيانات التطبيق.':'Application data deletion has been requested.');}
    catch(e:any){setError(e.message||t.error);}finally{setWorking(false);}
  }
  async function refreshOwner(){
    if(!isOwner)return;setWorking(true);setError('');
    try{
      const [stats,records,emojis]=await Promise.all([
        callEndpoint<AdminOverview>('getAdminOverview'),callEndpoint<AdminRecords>('ownerListSubscriptions'),callEndpoint<EmojiAsset[]>('ownerListEmoji')
      ]);
      setAdminStats(stats);setAdminRecords(records);setEmojiAssets(emojis);
    }catch(e:any){setError(e.message||t.error);}finally{setWorking(false);}
  }
  async function reloadAiModelList(){
    const result=await callAiGateway<{models:AIModelSummary[];allowPaidModels:boolean;allowPaidFallbacks?:boolean;allowPremiumModels?:boolean}>('/owner/models/list');
    setAiModels(Array.isArray(result.models)?result.models:[]);
    setAllowPaidModels(result.allowPaidModels===true);
    setAllowPaidFallbacks(result.allowPaidFallbacks===true);
    setAllowPremiumModels(result.allowPremiumModels===true);
  }
  async function refreshProviderDirectory(query=providerDirectorySearch){
    const result=await callAiGateway<{providers:ProviderDirectoryEntry[];sources:ProviderDirectorySource[]}>('/owner/provider-directory/list',{query});
    setProviderDirectory(Array.isArray(result.providers)?result.providers:[]);
    setProviderDirectorySources(Array.isArray(result.sources)?result.sources:[]);
  }
  async function reloadProviderConnections(){
    const connections:ProviderConnectionSummary[]=[];
    let cursor:string|null=null;
    let pages=0;
    do{
      const connectionPage: {connections:ProviderConnectionSummary[];nextCursor:string|null} = await callAiGateway<{connections:ProviderConnectionSummary[];nextCursor:string|null}>('/owner/provider-connections/list',{limit:100,cursor});
      if(Array.isArray(connectionPage.connections))connections.push(...connectionPage.connections);
      cursor=connectionPage.nextCursor||null;
      pages+=1;
      if(cursor&&pages>=50)throw new Error('provider_connection_page_limit_reached');
    }while(cursor);
    setProviderConnections(connections);
    setOpenRouterConnectionId((current)=>connections.some((item)=>item.id===current&&item.provider==='openrouter')?current:(connections.find((item)=>item.provider==='openrouter')?.id||''));
    setTogetherConnectionId((current)=>connections.some((item)=>item.id===current&&item.provider==='together')?current:(connections.find((item)=>item.provider==='together')?.id||''));
    setCloudflareConnectionId((current)=>connections.some((item)=>item.id===current&&item.provider==='cloudflare')?current:'');
  }
  async function saveOpenRouterConnection(){
    if(!isOwner||demoMode||!openRouterApiKey.trim())return;
    setAiBusy(true);setAiGatewayError('');setAiGatewayNotice('');
    try{
      await callAiGateway('/owner/provider-connections/save',{provider:'openrouter',apiKey:openRouterApiKey.trim()});
      setOpenRouterApiKey('');
      await reloadProviderConnections();
      setAiGatewayNotice(rtl?'تم حفظ اتصال OpenRouter وتشفير المفتاح داخل الخادم.':'OpenRouter connection saved; the key was encrypted by the Worker.');
    }catch(e:any){setAiGatewayError(e.message||'Could not save OpenRouter connection.');}
    finally{setAiBusy(false);}
  }
  async function saveTogetherConnection(){
    if(!isOwner||demoMode||!togetherApiKey.trim())return;
    setAiBusy(true);setAiGatewayError('');setAiGatewayNotice('');
    try{
      await callAiGateway('/owner/provider-connections/save',{provider:'together',apiKey:togetherApiKey.trim()});
      setTogetherApiKey('');
      await reloadProviderConnections();
      setAiGatewayNotice(rtl?'تم حفظ اتصال Together وتشفير المفتاح داخل الخادم.':'Together connection saved; the key was encrypted by the Worker.');
    }catch(e:any){setAiGatewayError(e.message||'Could not save Together connection.');}
    finally{setAiBusy(false);}
  }
  async function saveCloudflareConnection(){
    if(!isOwner||demoMode||!cloudflareApiKey.trim())return;
    if(!/^[a-fA-F0-9]{32}$/.test(cloudflareAccountId)){
      setAiGatewayError(rtl?'معرّف حساب Cloudflare يجب أن يتكون من 32 خانة سداسية عشرية.':'Cloudflare account ID must be exactly 32 hexadecimal characters.');
      return;
    }
    setAiBusy(true);setAiGatewayError('');setAiGatewayNotice('');
    try{
      await callAiGateway('/owner/provider-connections/save',{
        ...(cloudflareConnectionId?{id:cloudflareConnectionId}:{}),
        provider:'cloudflare',
        apiKey:cloudflareApiKey.trim(),
        accountId:cloudflareAccountId
      });
      setCloudflareApiKey('');
      setCloudflareAccountId('');
      await reloadProviderConnections();
      setAiGatewayNotice(rtl?'تم حفظ اتصال Cloudflare وتشفير المفتاح ومعرّف الحساب داخل الخادم.':'Cloudflare connection saved; the API token and account ID were encrypted by the Worker.');
    }catch(e:any){setAiGatewayError(e.message||'Could not save Cloudflare connection.');}
    finally{setAiBusy(false);}
  }
  async function syncTogetherModelCatalog(){
    if(!isOwner||demoMode||!togetherConnectionId)return;
    setAiBusy(true);setAiGatewayError('');setAiGatewayNotice('');setTogetherCatalogSyncResult('');
    try{
      const result=await callAiGateway<{
        status:string;provider:string;discovered:number;skippedAccountSpecific:number;
        modelDefinitions:{created:number;updated:number;stale:number;unchanged:number};
        connectionModelAccess:{created:number;updated:number;unchanged:number};error?:string
      }>('/owner/provider-model-definitions/discover',{providerConnectionId:togetherConnectionId});
      if(result.status!=='completed')throw new Error(result.error||'Together model discovery was partial. Retry from the beginning.');
      const message=rtl
        ? 'تمت مزامنة كتالوج Together: '+result.discovered+' نموذجاً، '+result.modelDefinitions.created+' جديداً، '+result.modelDefinitions.updated+' محدّثاً. تم تخطي '+result.skippedAccountSpecific+' نموذجاً خاصاً بالحساب.'
        : 'Together catalog synced: '+result.discovered+' models, '+result.modelDefinitions.created+' created, '+result.modelDefinitions.updated+' updated; '+result.skippedAccountSpecific+' account-specific models skipped.';
      setTogetherCatalogSyncResult(message);
    }catch(e:any){setAiGatewayError(e.message||'Could not sync Together model catalog.');}
    finally{setAiBusy(false);}
  }
  async function syncOpenRouterPublicCatalog(){
    if(!isOwner||demoMode||!openRouterConnectionId)return;
    setAiBusy(true);setAiGatewayError('');setAiGatewayNotice('');setCatalogSyncResult('');
    try{
      const result=await callAiGateway<{status:string;observed:number;pricingObserved:number;zeroPriceObservations:number;created:number;updated:number;unchanged:number;stale:number;error?:string}>('/owner/provider-model-definitions/sync-openrouter-catalog',{providerConnectionId:openRouterConnectionId});
      if(result.status!=='completed')throw new Error(result.error||'OpenRouter catalog sync was partial. Retry from the beginning.');
      const message=rtl
        ? 'تمت مزامنة كتالوج OpenRouter العام: '+result.observed+' نموذجاً، '+result.created+' جديداً، '+result.updated+' محدّثاً. السعر الصفري لا يثبت مجانية حصة الحساب.'
        : 'Public catalog synced: '+result.observed+' models, '+result.created+' created, '+result.updated+' updated. Zero-price observations do not prove free account entitlement.';
      setCatalogSyncResult(message);
    }catch(e:any){setAiGatewayError(e.message||'Could not sync OpenRouter public catalog.');}
    finally{setAiBusy(false);}
  }
  async function updateAiModelTiers(id:string, change:{billingTier?:'free'|'paid';accessTier?:'free'|'premium'}){
    if(!isOwner||demoMode)return;
    if(change.billingTier==='free'&&!window.confirm(rtl?'تأكدي أن حصة مفتاح المزوّد مجانية فعلاً لهذا النموذج. هل تحفظين التصنيف؟':'Confirm that this provider key/project has a genuinely free quota for this model. Save this classification?'))return;
    setAiBusy(true);setAiGatewayError('');setAiGatewayNotice('');
    try{
      await callAiGateway('/owner/models/tiers',{id,...change});
      await reloadAiModelList();
      setAiGatewayNotice(rtl?'تم تحديث تصنيف النموذج.':'Model access and billing classification updated.');
    }catch(e:any){setAiGatewayError(e.message||'Could not update model tiers.');}
    finally{setAiBusy(false);}
  }

  async function updatePaidModelsPolicy(enabled:boolean){
    if(!isOwner||demoMode)return;
    if(enabled&&!window.confirm(rtl?'تفعيل النماذج المدفوعة قد يسبب تكاليف من المزوّد. هل توافقين؟':'Enabling paid models can incur provider charges. Continue only if you accept those charges.'))return;
    setAiBusy(true);setAiGatewayError('');setAiGatewayNotice('');
    try{
      await callAiGateway('/owner/policy/paid',{enabled});
      await reloadAiModelList();
      setAiGatewayNotice(enabled?(rtl?'تم السماح اليدوي بالنماذج المدفوعة. لن تدخل في التحويل الاحتياطي.':'Paid models manually enabled. They will never be used as automatic fallbacks.'):(rtl?'تم منع النماذج المدفوعة وتعطيلها.':'Paid models blocked and deactivated.'));
    }catch(e:any){setAiGatewayError(e.message||'Could not update the cost policy.');}
    finally{setAiBusy(false);}
  }
  async function updatePaidFallbackPolicy(enabled:boolean){
    if(!isOwner||demoMode)return;
    if(enabled&&!allowPaidModels){setAiGatewayError(rtl?'اسمحي أولاً بالنماذج المدفوعة أو غير المؤكدة التكلفة.':'Enable paid/unknown models first.');return;}
    if(enabled&&!window.confirm(rtl?'قد يستخدم التحويل الاحتياطي نماذج قد تُحتسب عليها تكلفة من المزوّد. سيُستخدم فقط نموذج مختبَر ومفعّل، وبحد أقصى محاولتين احتياطيتين. متابعة؟':'Paid/unknown fallback models may incur provider charges. Only tested and active models are eligible; at most two fallback attempts are made. Continue?'))return;
    setAiBusy(true);setAiGatewayError('');setAiGatewayNotice('');
    try{
      await callAiGateway('/owner/policy/paid-fallbacks',{enabled});
      await reloadAiModelList();
      setAiGatewayNotice(enabled?(rtl?'تم تفعيل التحويل إلى النماذج المدفوعة/غير المؤكدة عند تعذّر النموذج الأساسي.':'Paid/unknown cross-provider fallbacks are enabled.'):(rtl?'تم إيقاف التحويل الاحتياطي المدفوع.':'Paid/unknown fallback is disabled.'));
    }catch(e:any){setAiGatewayError(e.message||'Could not update fallback policy.');}
    finally{setAiBusy(false);}
  }

  async function updatePremiumAccessPolicy(enabled:boolean){
    if(!isOwner||demoMode)return;
    if(enabled&&!window.confirm(rtl?'هذا يفتح جميع النماذج المصنفة Premium لكل المستخدمين، وليس للمشتركين فقط. هل تريدين السماح العام؟':'This global owner override unlocks all Premium-tagged models for every user, not subscribers only. Continue?'))return;
    setAiBusy(true);setAiGatewayError('');setAiGatewayNotice('');
    try{
      await callAiGateway('/owner/policy/premium-access',{enabled});
      await reloadAiModelList();
      setAiGatewayNotice(enabled?(rtl?'تم فتح نماذج Premium للجميع بواسطة المالك.':'Premium models globally unlocked by owner.'):(rtl?'تم قفل نماذج Premium مجدداً.':'Premium models locked again.'));
    }catch(e:any){setAiGatewayError(e.message||'Could not update Premium access policy.');}
    finally{setAiBusy(false);}
  }

  async function sendChatMessage(){
    const text=chatInput.trim();
    if(!text||!chatConsent||chatBusy)return;
    const outgoing=[...chatMessages,{role:'user' as const,content:text}].slice(-8);
    setChatMessages(outgoing);setChatInput('');setChatBusy(true);setChatError('');
    try{
      const result=await callAiChat<{reply:string;provider:string;modelId:string;resolvedModelId:string;costTier:'free'|'paid';fallbackUsed:boolean}>({consent:{accepted:true,policyVersion:AI_CHAT_PRIVACY_POLICY_VERSION},messages:outgoing.filter(item=>item.role==='user').map(item=>({role:'user' as const,content:item.content}))});
      setChatMessages([...outgoing,{role:'assistant' as const,content:result.reply,modelId:result.resolvedModelId||result.modelId,fallbackUsed:result.fallbackUsed}].slice(-10));
    }catch(e:any){setChatMessages(chatMessages);setChatInput(text);setChatError(e.message||'AI service is unavailable.');}
    finally{setChatBusy(false);}
  }

  async function refreshAiModels(){
    if(!isOwner)return;setAiBusy(true);setAiGatewayError('');setAiGatewayNotice('');
    try{
      const health=await checkAiGatewayHealth();
      if(health.status!=='ok')throw new Error('AI Gateway health check failed.');
      setAiGatewayStatus('online');
      await reloadAiModelList();
      await Promise.all([refreshProviderDirectory('').catch((error:any)=>setAiGatewayError(error.message||'Provider directory is unavailable.')),reloadProviderConnections().catch((error:any)=>setAiGatewayError(error.message||'Provider connections are unavailable.'))]);
    }catch(e:any){setAiGatewayStatus('offline');setAiGatewayError(e.message||'AI Gateway is unavailable.');}
    finally{setAiBusy(false);}
  }
  async function saveAiModel(form:HTMLFormElement){
    if(!isOwner||demoMode)return;const data=new FormData(form);setAiBusy(true);setAiGatewayError('');setAiGatewayNotice('');
    try{
      await callAiGateway('/owner/models/save',{
        provider:String(data.get('provider')||aiProvider),
        label:String(data.get('label')||aiModelLabel),
        modelId:String(data.get('modelId')||aiModelId),
        apiKey:String(data.get('apiKey')||''),
        billingTier:String(data.get('billingTier')||aiBillingTier),
        accessTier:String(data.get('accessTier')||aiAccessTier)
      });
      const keyInput=form.elements.namedItem('apiKey') as HTMLInputElement|null;
      if(keyInput)keyInput.value='';
      setAiGatewayNotice(rtl?'تم حفظ النموذج والمفتاح بصورة مشفّرة. اختبري الاتصال قبل التفعيل.':'Model saved and its key encrypted. Test the connection before activation.');
      await reloadAiModelList();
    }catch(e:any){setAiGatewayError(e.message||'Could not save model.');}
    finally{setAiBusy(false);}
  }
  async function testAiModel(id:string){
    setAiBusy(true);setAiGatewayError('');setAiGatewayNotice('');
    try{
      const result=await callAiGateway<{ok:boolean;latencyMs:number;errorCode:string|null}>('/owner/models/test',{id});
      await reloadAiModelList();
      setAiGatewayNotice(result.ok
        ? (rtl?`نجح الاختبار · ${result.latencyMs} ms`:`Connection test passed · ${result.latencyMs} ms`)
        : (rtl?`فشل الاختبار: ${result.errorCode||'خطأ غير محدد'}`:`Test failed: ${result.errorCode||'unknown error'}`));
    }catch(e:any){setAiGatewayError(e.message||'Model test failed.');}
    finally{setAiBusy(false);}
  }
  async function setAiModelDefault(id:string){
    setAiBusy(true);setAiGatewayError('');setAiGatewayNotice('');
    try{await callAiGateway('/owner/models/default',{id});await reloadAiModelList();setAiGatewayNotice(rtl?'تم تعيين النموذج الافتراضي.':'Default model updated.');}
    catch(e:any){setAiGatewayError(e.message||'Could not set default model.');}
    finally{setAiBusy(false);}
  }
  async function clearAiModelDefault(id:string){
    setAiBusy(true);setAiGatewayError('');setAiGatewayNotice('');
    try{await callAiGateway('/owner/models/clear-default',{id});await reloadAiModelList();setAiGatewayNotice(rtl?'تم إلغاء تعيين النموذج الافتراضي.':'Default model cleared.');}
    catch(e:any){setAiGatewayError(e.message||'Could not clear default model.');}
    finally{setAiBusy(false);}
  }
  async function toggleAiModel(model:AIModelSummary){
    setAiBusy(true);setAiGatewayError('');setAiGatewayNotice('');
    try{await callAiGateway('/owner/models/toggle',{id:model.id,active:!model.active});await reloadAiModelList();setAiGatewayNotice(rtl?'تم تحديث حالة النموذج.':'Model status updated.');}
    catch(e:any){setAiGatewayError(e.message||'Could not update model.');}
    finally{setAiBusy(false);}
  }
  async function deleteAiModel(model:AIModelSummary){
    const prompt=rtl?'حذف هذا النموذج ومفتاحه المشفّر؟':'Delete this model and its encrypted key?';
    if(!window.confirm(prompt))return;
    setAiBusy(true);setAiGatewayError('');setAiGatewayNotice('');
    try{await callAiGateway('/owner/models/delete',{id:model.id});await reloadAiModelList();setAiGatewayNotice(rtl?'تم حذف النموذج.':'Model deleted.');}
    catch(e:any){setAiGatewayError(e.message||'Could not delete model.');}
    finally{setAiBusy(false);}
  }
  async function updatePlan(plan:Plan,form:HTMLFormElement){
    const data=new FormData(form);setWorking(true);setError('');
    try{
      await callEndpoint('ownerUpsertPlan',{
        slug:plan.slug,nameEn:String(data.get('nameEn')||plan.nameEn),nameAr:String(data.get('nameAr')||plan.nameAr),
        descriptionEn:plan.descriptionEn,descriptionAr:plan.descriptionAr,
        durationUnit:String(data.get('durationUnit')||plan.durationUnit),durationValue:Number(data.get('durationValue')||plan.durationValue),
        priceStars:data.get('priceStars')===''?null:Number(data.get('priceStars')),
        active:data.get('active')==='on',allowRecurring:data.get('allowRecurring')==='on',sortOrder:plan.sortOrder??0
      });
      await refreshCore();await refreshOwner();setNotice(rtl?'تم تحديث الخطة.':'Plan settings updated.');
    }catch(e:any){setError(e.message||t.error);}finally{setWorking(false);}
  }
  async function issueCode(){
    setWorking(true);setError('');setIssuedCode('');
    try{
      const result=await callEndpoint<{code:string}>('ownerIssueActivationCode',{
        boundTelegramId:Number(targetId),planSlug:issuePlanSlug,purpose,validHours:Number(validHours),note:'Owner-issued single-use grant'
      });
      setIssuedCode(result.code);await refreshOwner();
    }catch(e:any){setError(e.message||t.error);}finally{setWorking(false);}
  }
  async function refundPayment(id:number){
    const message=rtl?'هل تريد استرداد هذه الدفعة من Telegram Stars؟':'Refund this Telegram Stars payment?';
    const confirmed=tg?.showConfirm?await new Promise<boolean>(resolve=>tg.showConfirm!(message,resolve)):confirm(message);
    if(!confirmed)return;setWorking(true);setError('');
    try{await callEndpoint('ownerRefundStarPayment',{transactionId:id});await refreshOwner();}
    catch(e:any){setError(e.message||t.error);}finally{setWorking(false);}
  }
  async function revokeCode(id:number){
    const prompt=rtl?'هل تريد إلغاء هذا الكود قبل استخدامه؟':'Revoke this unused activation code?';
    const confirmed=tg?.showConfirm?await new Promise<boolean>(resolve=>tg.showConfirm!(prompt,resolve)):confirm(prompt);
    if(!confirmed)return;setWorking(true);setError('');
    try{await callEndpoint('ownerRevokeActivationCode',{id});await refreshOwner();}
    catch(e:any){setError(e.message||t.error);}finally{setWorking(false);}
  }
  async function toggleEmoji(item:EmojiAsset){
    setWorking(true);setError('');
    try{await callEndpoint('ownerUpdateEmoji',{id:item.id,active:!item.active,label:item.label});await refreshOwner();}
    catch(e:any){setError(e.message||t.error);}finally{setWorking(false);}
  }

  const pendingGate=Boolean(profile && (!profile.termsAcknowledged || !profile.privacyAcknowledged));
  const plans=billing?.plans||[];
  const selected=plans.find(p=>p.slug===selectedPlan);
  const supportRequestMessage = [
    rtl ? 'مرحباً، أود الاستفسار عن أهليتي للحصول على كود تفعيل من دعم RxORA.' : 'Hello, I would like to ask about my eligibility for an RxORA support-issued activation code.',
    `${rtl?'الخطة المحددة':'Selected plan'}: ${selected?planName(selected,lang):'—'}`,
    `${rtl?'رمز الخطة':'Plan ID'}: ${selected?.slug || '—'}`,
    `${rtl?'المدة':'Duration'}: ${selected ? `${selected.durationValue} ${selected.durationUnit==='month'?(rtl?'شهر':'month(s)'):(rtl?'يوم':'day(s)')}` : '—'}`,
    `${rtl?'السعر':'Price'}: ${selected?.priceStars!==null && selected?.priceStars!==undefined ? `${selected.priceStars} ${t.stars}` : t.pricePending}`,
    `${rtl?'حالة الخطة':'Plan availability'}: ${selected ? (selected.active&&selected.configured?t.configuredPlan:t.notConfigured) : '—'}`,
    `${rtl?'معرّف Telegram':'Telegram account ID'}: ${localPreviewRuntime ? (rtl?'معاينة محلية — لا يوجد معرّف':'Local preview — no Telegram ID') : (profile?.telegramId ?? '—')}`,
    `${rtl?'اسم المستخدم':'Username'}: ${profile?.username ? `@${profile.username}` : '—'}`,
    `${rtl?'الاشتراك الحالي':'Current subscription'}: ${billing?.subscription ? `${billing.subscription.planSlug} (${billing.subscription.status})` : t.noSubscription}`,
    rtl ? 'أفهم أن أكواد الدعم تخضع للأهلية وليست بديلاً عن الدفع عبر Telegram Stars.' : 'I understand support-issued codes are eligibility-based and are not an alternative to paying with Telegram Stars.'
  ].join('\n');
  const supportRequestUrl = (() => {
    try {
      const url = new URL(TELEGRAM_SUPPORT_URL);
      url.searchParams.set('text', supportRequestMessage);
      return url.toString();
    } catch {
      return `https://t.me/${SUPPORT_USERNAME}?text=${encodeURIComponent(supportRequestMessage)}`;
    }
  })();
  const nav=[
    {id:'home' as Page,icon:House,label:t.home},
    {id:'assistant' as Page,icon:Bot,label:t.assistant},
    {id:'scan' as Page,icon:FileText,label:t.scan},
    {id:'calculator' as Page,icon:Calculator,label:t.calculator}
  ];
  const desktopNav=[
    ...nav,
    {id:'clinical' as Page,icon:HeartPulse,label:t.clinical},
    {id:'schedule' as Page,icon:Clock3,label:t.reminders},
    {id:'notifications' as Page,icon:Bell,label:t.notifications},
    {id:'premium' as Page,icon:Zap,label:t.premium}
  ];

  if(deletionComplete)return <div className={`loading-screen ${theme} bootstrap-error`}><img src="/brand/rxora-mark.png" alt="RxORA"/><img className="loading-wordmark" src="/brand/rxora-wordmark.png" alt="RxORA"/><p>{rtl?'تم استلام طلب حذف بيانات RxORA.':'Your RxORA data-deletion request has been processed.'}</p><button className="primary-button" onClick={()=>tg?.close?.()}>{rtl?'العودة إلى Telegram':'Return to Telegram'}</button></div>;
  if(loading)return <div className={`loading-screen ${theme}`}><img src="/brand/rxora-mark.png" alt="RxORA"/><img className="loading-wordmark" src="/brand/rxora-wordmark.png" alt="RxORA"/><p>{t.appTag}</p><span className="loading-dot"/></div>;
  if(!profile)return <div className={`loading-screen ${theme} bootstrap-error`}><img src="/brand/rxora-mark.png" alt="RxORA"/><img className="loading-wordmark" src="/brand/rxora-wordmark.png" alt="RxORA"/><p>{bootstrapError || t.bootstrapFailed}</p><button className="primary-button" onClick={retryBootstrap}>{t.retry}</button></div>;

  return (
    <div className={`app ${rtl?'rtl':''} ${theme}`}>
      <div className="aurora aurora-one"/><div className="aurora aurora-two"/>
      <header className="topbar">
        <button className={`icon-button menu-trigger ${page==='settings'?'active':''}`} onClick={()=>navigate('settings')} aria-label={t.settingsTitle} aria-current={page==='settings'?'page':undefined}><Settings2 size={20}/></button>
        <button className="brand" onClick={()=>navigate('home')} aria-label="RxORA home">
          <img className="brand-mark" src="/brand/rxora-mark.png" alt=""/>
          <span className="brand-copy"><strong>RxORA <i>AI</i></strong><small>{t.appTag}</small></span>
        </button>
        <div className="top-actions">
          <button className="icon-button notification-trigger" onClick={()=>navigate('notifications')} aria-label={t.notifications}><Bell size={18}/></button>
          <button className="profile-chip" onClick={()=>navigate('profile')} aria-label={t.profile}>
            {showAvatar?<img src={avatarUrl} alt="" referrerPolicy="no-referrer" onError={()=>setAvatarFailed(true)}/>:<span className="avatar-fallback"><UserRound size={17}/></span>}
          </button>
        </div>
      </header>

      {demoMode&&<div className="local-demo-banner" role="status"><span className="local-demo-badge">DEMO</span><div><b>{rtl?'وضع المعاينة المحلية':'Local preview mode'}</b><small>{rtl?'بيانات تجريبية فقط. الحساب والدفع والاتصالات بالخادم معطّلة؛ النتائج الحسابية للاختبار وليست توصية علاجية.':'Sample data only. Account, payment and server actions are disabled. Calculations are for testing, not treatment recommendations.'}</small></div></div>}

      {error&&<div className="alert error" role="alert"><AlertTriangle size={17}/><span>{error}</span><button onClick={()=>setError('')} aria-label="Dismiss"><X size={15}/></button></div>}
      {notice&&<div className="alert success" role="status"><Check size={17}/><span>{notice}</span><button onClick={()=>setNotice('')} aria-label="Dismiss"><X size={15}/></button></div>}

      {pendingGate?(
        <main className="consent-panel glass">
          <div className="eyebrow"><LockKeyhole size={15}/> RXORA TRUST CENTER</div>
          <h1>{t.privacyGate}</h1>
          <p>{rtl?'قبل استخدام الخدمات، راجعي شروط الاستخدام وإشعار الخصوصية. لن نطلب موافقة معالجة بيانات صحية حتى تصبح ميزة معالجة الوصفات جاهزة ومعلنة بشكل مستقل.':'Before using RxORA, review the Terms and Privacy Notice. Health-data processing consent will be requested separately only when prescription processing is ready.'}</p>
          <div className="legal-links"><a href={rtl?'/legal/terms-ar.html':'/legal/terms-en.html'} target="_blank" rel="noreferrer"><BookOpen size={16}/>{t.terms}</a><a href={rtl?'/legal/privacy-ar.html':'/legal/privacy-en.html'} target="_blank" rel="noreferrer"><ShieldCheck size={16}/>{t.privacy}</a></div>
          <label className="check-row"><input type="checkbox" checked={termsChecked} onChange={e=>setTermsChecked(e.target.checked)}/><span>{t.termsCheck}</span></label>
          <label className="check-row"><input type="checkbox" checked={privacyChecked} onChange={e=>setPrivacyChecked(e.target.checked)}/><span>{t.privacyCheck}</span></label>
          <p className="micro-note">{rtl?'الموافقة على الشروط والخصوصية لا تعني الموافقة على معالجة الوصفات أو البيانات الصحية.':'Acknowledging Terms and Privacy does not grant consent to process prescription images or health data.'}</p>
          <button className="primary-button full" disabled={!termsChecked||!privacyChecked||working} onClick={savePolicies}>{working?t.loading:t.continue}<ChevronRight size={17}/></button>
        </main>
      ):(
        <>
        <aside className="desktop-sidebar glass" aria-label={rtl?'التنقل الرئيسي':'Primary navigation'}>
          <button className="desktop-brand" onClick={()=>navigate('home')} aria-label="RxORA home">
            <img src="/brand/rxora-mark.png" alt=""/>
            <span><b>RxORA <i>AI</i></b><small>{rtl?'مساحة الرعاية الدوائية':'MEDICATION WORKSPACE'}</small></span>
          </button>
          <button className="desktop-profile" onClick={()=>navigate('profile')}>
            <span className="desktop-avatar">{showAvatar?<img src={avatarUrl} alt="" referrerPolicy="no-referrer" onError={()=>setAvatarFailed(true)}/>:<UserRound size={20}/>}</span>
            <span><b>{displayName}</b><small>{username?`@${username}`:t.account}</small></span>
            <ChevronRight size={15}/>
          </button>
          <div className="desktop-nav-label">{rtl?'القائمة الرئيسية':'WORKSPACE'}</div>
          <nav className="desktop-nav">
            {desktopNav.map(({id,icon:Icon,label})=><button key={id} className={page===id?'active':''} aria-current={page===id?'page':undefined} onClick={()=>navigate(id)}><Icon size={18}/><span>{label}</span>{page===id&&<span className="desktop-nav-indicator"/>}</button>)}
          </nav>
          <div className="desktop-sidebar-footer">
            {billing?.subscription&&<button className="desktop-plan" onClick={()=>navigate('premium')}><BadgeCheck size={17}/><span><b>{rtl?'اشتراك Premium فعال':'Premium active'}</b><small>{billing.subscription.planSlug}</small></span><ChevronRight size={14}/></button>}
            <div className="desktop-quick-settings">
              <div className="desktop-select-setting"><span><Sun size={14}/>{t.appearance}</span><InlineDropdown compact ariaLabel={t.appearance} value={theme} options={[{value:'light',label:t.light},{value:'dark',label:t.dark},{value:'black',label:t.black}]} onChange={value=>{setTheme(value as Theme);tap();}}/></div>
              <div className="desktop-select-setting"><span><Languages size={14}/>{t.language}</span><InlineDropdown compact ariaLabel={t.language} value={lang} options={[{value:'ar',label:'العربية'},{value:'en',label:'English'}]} onChange={value=>changeLanguage(value as Lang)}/></div>
            </div>
            <button className={`desktop-settings-button ${page==='settings'?'active':''}`} onClick={()=>navigate('settings')} aria-current={page==='settings'?'page':undefined}><Settings2 size={17}/><span>{rtl?'الإعدادات والدعم':'Settings & support'}</span><ChevronRight size={14}/></button>
            <div className="desktop-support-links"><a href={TELEGRAM_SUPPORT_URL} target="_blank" rel="noreferrer"><TelegramBrandIcon size={15}/>{rtl?'الدعم على Telegram':'Telegram support'}</a><a href={WHATSAPP_URL} target="_blank" rel="noreferrer"><WhatsAppBrandIcon size={15}/>{rtl?'واتساب':'WhatsApp'}</a></div>
          </div>
        </aside>
        <main className="main-content">
          {page==='home'&&<>
            <section className="welcome-row dashboard-welcome">
              <div><small>{rtl?'مرحباً بعودتك':'WELCOME BACK'}</small><h1>{displayName}</h1><p>{t.sub}</p></div>
              <div className="welcome-avatar">{showAvatar?<img src={avatarUrl} alt="" referrerPolicy="no-referrer" onError={()=>setAvatarFailed(true)}/>:<UserRound size={27}/>}</div>
            </section>
            <section className="hero glass dashboard-hero">
              <div className="hero-copy"><div className="eyebrow"><Sparkles size={14}/> RXORA INTELLIGENCE</div><h2>{t.hello}</h2><p>{rtl?'افتحي الوصفة أو استخدمي الحاسبة الحسابية أو تصفحي مركز سلامة الأدوية.':'Open a prescription, use the arithmetic dose calculator, or explore the medication safety center.'}</p><button className="primary-button" onClick={()=>navigate('scan')}><ScanLine size={17}/>{rtl?'فتح الوصفات':'Open prescriptions'}<ChevronRight size={16}/></button></div>
              <div className="hero-art"><img src="/brand/rxora-mark.png" alt=""/><span>RxORA AI</span></div>
            </section>
            <div className="section-title dashboard-section-title"><div><small>RXORA TOOLS</small><h2>{t.services}</h2></div><Activity size={20}/></div>
            <div className="service-grid dashboard-service-grid">
              <button className="service-card glass" onClick={()=>navigate('assistant')}><span className="service-icon blue"><Bot/></span><b>{t.assistant}</b><small>{rtl?'محادثة الذكاء الاصطناعي':'AI conversation interface'}</small><ChevronRight className="card-arrow"/></button>
              <button className="service-card glass" onClick={()=>navigate('scan')}><span className="service-icon cyan"><FileText/></span><b>{t.scan}</b><small>{rtl?'تصوير ورفع ومعاينة':'Capture, upload and preview'}</small><ChevronRight className="card-arrow"/></button>
              <button className="service-card glass" onClick={()=>navigate('calculator')}><span className="service-icon violet"><Calculator/></span><b>{t.calculator}</b><small>{rtl?'حساب رياضي للجرعة المدخلة':'Arithmetic conversion only'}</small><ChevronRight className="card-arrow"/></button>
              <button className="service-card glass" onClick={()=>navigate('clinical')}><span className="service-icon green"><HeartPulse/></span><b>{t.clinical}</b><small>{rtl?'التداخلات والتحذيرات والبدائل':'Interactions, warnings and alternatives'}</small><ChevronRight className="card-arrow"/></button>
            </div>
            {billing?.subscription&&<div className="subscription-strip glass"><BadgeCheck/><div><b>{t.subscription}</b><small>{billing.subscription.planSlug} · {t.expiry} {formatDate(billing.subscription.endsAt,lang,profile?.timezone)}</small></div><button onClick={()=>navigate('premium')}>{t.premium}</button></div>}
            <div className="safety-note glass"><ShieldCheck size={18}/><span>{t.notice}</span></div>
          </>}

          {page==='assistant'&&<section className="assistant-shell glass">
            <div className="assistant-head"><div className="assistant-emblem"><img src="/brand/rxora-mark.png" alt=""/></div><div><div className="eyebrow">RXORA AI</div><h1>{t.assistant}</h1><small className="status-pill pending"><span/>{rtl?'معلومات تعليمية عامة':'General education only'}</small></div><button className="icon-button" onClick={()=>navigate('clinical')}><ShieldCheck size={18}/></button></div>
            <div className="assistant-chat-warning"><b>{rtl?'تنبيه الخصوصية والسلامة':'Privacy and safety notice'}</b><p>{rtl?'تُرسل رسائلك إلى OpenRouter ومزوّد النموذج الذي يختاره. لا تكتبي اسم المريض أو رقم هاتفه أو رقمه الطبي أو أي معلومة تكشف هويته، ولا ترسلي وصفات أو صور سجلات مرضى.':'Your messages are sent to OpenRouter and the upstream model provider selected for the request. Do not enter patient names, phone numbers, medical record numbers, identifying details, prescription images, or patient records.'}</p><p>{rtl?'المساعد للتثقيف العام فقط. لا يشخّص ولا يصف علاجاً ولا يحدد جرعات أو يفحص التداخلات بصورة سريرية معتمدة.':'This assistant is for general education only. It does not diagnose, prescribe, determine doses, or provide clinically validated interaction checks.'}</p></div>
            <label className="assistant-chat-consent"><input type="checkbox" checked={chatConsent} onChange={e=>{const accepted=e.target.checked;setChatConsent(accepted);setChatError('');if(!accepted)void revokeAiChatConsent().catch((error:any)=>setChatError(error.message||'Could not revoke consent.'));}}/><span>{rtl?'أوافق على إرسال الرسائل إلى مزوّد ذكاء اصطناعي خارجي للتثقيف العام. لن أرسل بيانات مرضى أو معلومات تعريفية. يخزّن RxORA رقم حساب Telegram وإصدار الموافقة ووقت قبولها فقط، ولا يخزن نص المحادثة. إلغاء التحديد يسحب الموافقة ويحذف سجلها.':'I agree to send my messages to an external AI provider for general education. I will not submit patient records or identifying details. RxORA stores only my Telegram account ID, policy version, and acceptance time—not chat text. Unchecking revokes consent and deletes that record.'}</span></label>
            <div className="assistant-chat-messages" aria-live="polite">
              {chatMessages.length===0?<div className="assistant-chat-empty"><Bot size={28}/><b>{rtl?'اسأل عن مفهوم دوائي أو طبي عام':'Ask about a general medical or medication concept'}</b><small>{rtl?'مثال: ما الفرق بين المضاد الحيوي ومضاد الالتهاب؟':'Example: What is the difference between an antibiotic and an anti-inflammatory medicine?'}</small></div>:chatMessages.map((message,index)=><div className={`assistant-chat-message ${message.role}`} key={`${index}-${message.role}`}><small>{message.role==='user'?(rtl?'أنت':'You'):'RxORA AI'}{message.role==='assistant'&&message.modelId?` · ${message.modelId}`:''}</small><p>{message.content}</p>{message.fallbackUsed&&<em>{rtl?'تم استخدام نموذج مجاني احتياطي':'A free fallback model was used'}</em>}</div>)}
              {chatBusy&&<div className="assistant-chat-message assistant"><small>RxORA AI</small><p>{rtl?'يجري إعداد الإجابة…':'Preparing an answer…'}</p></div>}
            </div>
            {chatError&&<div className="ai-message error" role="alert">{chatError}</div>}
            <form className="assistant-chat-compose" onSubmit={e=>{e.preventDefault();void sendChatMessage();}}>
              <textarea value={chatInput} onChange={e=>setChatInput(e.target.value)} maxLength={2000} rows={2} disabled={!chatConsent||chatBusy} placeholder={rtl?'اكتب سؤالاً تعليمياً عاماً…':'Write a general educational question…'}/>
              <button className="send-button" type="submit" disabled={!chatConsent||chatBusy||!chatInput.trim()} aria-label={rtl?'إرسال':'Send'}>{chatBusy?<RotateCcw size={18}/>:<ChevronRight size={18}/>}</button>
            </form>
            <p className="micro-note centered">{rtl?'لا يحفظ RxORA نص المحادثة. يُحفظ رقم الحساب وإصدار الموافقة ووقت قبولها فقط، ويحذف سجل الموافقة عند إلغائها. قد يعالج مزوّد النموذج الرسائل أو يحتفظ بها وفق شروطه. المعلومات ليست تشخيصاً أو وصفة علاجية.':'RxORA does not store chat text. It stores only the Telegram account ID, policy version, and acceptance timestamp, and deletes that consent record when revoked. The upstream provider may process or retain messages under its own terms. This is not diagnosis or prescribing.'}</p>
          </section>}

          {page==='scan'&&<section className="content-panel glass">
            <div className="eyebrow"><ScanLine size={14}/> PRESCRIPTION INTAKE</div><h1>{t.scan}</h1><p>{t.scanCopy}</p>
            <div className="upload-zone" onClick={()=>imagePickerRef.current?.click()} role="button" tabIndex={0} onKeyDown={e=>{if(e.key==='Enter'||e.key===' ')imagePickerRef.current?.click();}}><div className="upload-symbol"><Upload size={27}/></div><b>{rtl?'اختاري صور الوصفة أو ملف PDF':'Choose prescription images or PDF'}</b><small>{rtl?'JPG · PNG · WEBP · PDF':'JPG · PNG · WEBP · PDF'}</small><button className="secondary-button" type="button" onClick={e=>{e.stopPropagation();imagePickerRef.current?.click();}}><FolderOpen size={16}/>{t.upload}</button></div>
            <div className="upload-actions"><button className="secondary-button" onClick={()=>cameraPickerRef.current?.click()}><Camera size={17}/>{t.camera}</button><button className="secondary-button" onClick={()=>imagePickerRef.current?.click()}><FilePlus2 size={17}/>{t.upload}</button></div>
            <input ref={cameraPickerRef} className="hidden-input" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={e=>{selectFiles(e.target.files);e.currentTarget.value='';}}/>
            <input ref={imagePickerRef} className="hidden-input" type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf" multiple onChange={e=>{selectFiles(e.target.files);e.currentTarget.value='';}}/>
            <div className="upload-list-head"><h3>{rtl?'الملفات المختارة':'Selected files'}</h3>{selectedFiles.length>0&&<button className="text-button" onClick={()=>setSelectedFiles([])}><Trash2 size={14}/>{t.clear}</button>}</div>
            {filePreviews.length===0?<div className="empty-state"><FileImage size={26}/><b>{t.noFiles}</b><small>{t.fileLimit}</small></div>:<div className="file-list">{filePreviews.map(item=><div className="file-row glass" key={item.id}>{/\.(jpe?g|png|webp)$/i.test(item.file.name)||item.file.type.startsWith('image/')?<img src={item.url} alt="Local image preview"/>:<span className="pdf-thumb"><FileText/></span>}<div><b>{item.file.name}</b><small>{(item.file.size/1024/1024).toFixed(2)} MB · {item.file.type||'File'}</small>{(item.file.type==='application/pdf'||/\.pdf$/i.test(item.file.name))&&<a className="pdf-preview-link" href={item.url} target="_blank" rel="noreferrer">{rtl?'معاينة PDF':'Preview PDF'} <ExternalLink size={12}/></a>}</div><button className="icon-button remove-file" onClick={()=>removeFile(item.id)} aria-label={t.remove}><X size={16}/></button></div>)}</div>}
            {selectedFiles.length>0&&<div className="notice-box"><ShieldAlert size={16}/>{t.localPreview}</div>}
          </section>}

          {page==='calculator'&&<MedicalCalculationWorkspace rtl={rtl} theme={theme} history={calculationHistory} onAddHistory={entry=>setCalculationHistory(current=>[entry,...current].slice(0,100))} onClearHistory={()=>setCalculationHistory([])}/> }

          {page==='clinical'&&<section className="content-panel glass">
            <div className="eyebrow"><Stethoscope size={14}/> MEDICATION SAFETY</div><h1>{t.clinical}</h1><p>{t.drugCopy}</p>
            <div className="clinical-tools">
              {[{icon:ArrowLeft,title:t.interactions,detail:rtl?'مراجعة التداخلات بين الأدوية':'Drug–drug interaction screening'},{icon:Pill,title:t.alternatives,detail:rtl?'بدائل المادة الفعالة والتكافؤ':'Therapeutic alternatives and equivalents'},{icon:CreditCard,title:t.prices,detail:rtl?'الأسعار حسب البلد والصيدلية':'Regional and pharmacy-specific pricing'},{icon:ShieldAlert,title:t.warnings,detail:rtl?'الحمل والرضاعة والأطفال والأمراض المزمنة':'Pregnancy, lactation, pediatrics and chronic disease'}].map((item,i)=><div className="clinical-tool glass" key={i}><span><item.icon size={19}/></span><div><b>{item.title}</b><small>{item.detail}</small></div><Clock3 size={16} className="pending-check"/></div>)}
            </div>
            <div className="notice-box"><ShieldAlert size={17}/>{t.clinicalUnavailable}</div>
          </section>}

          {page==='notifications'&&<section className="content-panel glass notification-panel">
            <div className="notification-heading">
              <div><div className="eyebrow"><Bell size={14}/> RXORA INBOX</div><h1>{t.notifications}</h1><p>{t.notificationsHint}</p></div>
              <span className="notification-status" role="status"><span className="notification-status-dot"/>{t.notificationsStatus}</span>
            </div>
            <div className="notification-empty-card">
              <div className="notification-illustration"><Bell size={28}/><span><Sparkles size={14}/></span></div>
              <div className="notification-empty-copy"><b>{t.noNotifications}</b><p>{t.notificationsEmptyDetail}</p></div>
            </div>
            <div className="notification-footnote"><ShieldCheck size={16}/><span>{t.notificationsNoSamples}</span></div>
          </section>}

          {page==='schedule'&&<section className="content-panel glass reminder-panel">
            <div className="notification-heading">
              <div><div className="eyebrow"><Clock3 size={14}/> MEDICATION ORGANIZER</div><h1>{t.reminders}</h1><p>{t.reminderCopy}</p></div>
              <button className="secondary-button" type="button" onClick={()=>void refreshReminders()} disabled={remindersLoading || localPreviewRuntime}><RotateCcw size={15}/>{t.reminderRefresh}</button>
            </div>
            <div className="notice-box warning"><ShieldAlert size={17}/><span>{t.reminderNoDelivery} {t.reminderStatus}</span></div>
            {localPreviewRuntime ? <div className="empty-state"><Bell size={27}/><b>{t.disabled}</b><small>{rtl?'لا تتصل المعاينة المحلية بحساب حقيقي أو بالخادم.':'Local preview does not connect to a real account or server.'}</small></div> : <>
              <div className="reminder-consent glass">
                <label className="reminder-consent-toggle"><input type="checkbox" checked={Boolean(profile?.healthProcessingGranted)} disabled={reminderConsentBusy} onChange={event=>void updateReminderConsent(event.target.checked)}/><span><b>{t.reminderConsentTitle}</b><small>{t.reminderConsentCopy}</small></span></label>
              </div>
              {profile?.healthProcessingGranted ? <form className="reminder-form" onSubmit={createReminder}>
                <label>{t.reminderLabel}<input type="text" value={reminderLabel} onChange={event=>setReminderLabel(event.target.value)} maxLength={120} required autoComplete="off" placeholder={rtl?'مثال: تذكير شخصي':'Example: Personal reminder'}/></label>
                <label>{t.reminderDate}<input type="datetime-local" value={reminderDateTime} onChange={event=>setReminderDateTime(event.target.value)} required min={toLocalDateTimeInput(Date.now()+60000)} max={toLocalDateTimeInput(Date.now()+90*86400000)}/><small>{t.reminderTimezone} · {deviceTimeZone}</small></label>
                <p className="micro-note">{t.reminderLabelHint}</p>
                <button className="primary-button full" type="submit" disabled={reminderSaving || !reminderLabel.trim() || !reminderDateTime}>{reminderSaving?<RotateCcw size={16}/>:<Plus size={16}/>} {reminderSaving?t.loading:t.reminderCreate}</button>
              </form> : <p className="micro-note reminder-consent-required">{t.reminderConsentRequired}</p>}
              <div className="upload-list-head reminder-list-head"><h3>{t.reminders}</h3><span>{reminders.length}</span></div>
              {remindersLoading ? <div className="empty-state"><RotateCcw size={23}/><b>{t.reminderLoading}</b></div> : reminders.length===0 ? <div className="empty-state"><Bell size={27}/><b>{t.reminderEmpty}</b></div> : <div className="reminder-list">{reminders.map(item=>{
                const statusLabel = item.status==='pending'?t.reminderPending:item.status==='sending'?t.reminderSending:item.status==='sent'?t.reminderSent:item.status==='cancelled'?t.reminderCancelledStatus:item.status==='delivery_unknown'?t.reminderUnknown:item.status;
                return <article className="reminder-item glass" key={item.id}><div className="reminder-item-copy"><b>{item.label}</b><time dateTime={Number.isFinite(new Date(item.dueAt*1000).getTime()) ? new Date(item.dueAt*1000).toISOString() : undefined}>{formatReminderDateTime(item.dueAt,item.timezone||deviceTimeZone,lang)}</time><small>{statusLabel} · {item.timezone}</small></div>{item.status==='pending'&&<button className="danger-small" type="button" onClick={()=>void cancelReminder(item.id)} disabled={reminderActionId===item.id}>{reminderActionId===item.id?<RotateCcw size={14}/>:<Trash2 size={14}/>} {t.reminderCancel}</button>}</article>;
              })}</div>}
            </>}
          </section>}

          {page==='settings'&&<section className="content-panel glass settings-panel">
            <div className="eyebrow"><Settings2 size={14}/> RXORA SETTINGS</div>
            <h1>{t.settingsTitle}</h1>
            <p>{t.settingsHint}</p>
            <div className="settings-account-summary glass">
              <div className="settings-account-avatar">{showAvatar?<img src={avatarUrl} alt="" referrerPolicy="no-referrer" onError={()=>setAvatarFailed(true)}/>:<UserRound size={25}/>}</div>
              <div><b>{displayName}</b><small>{username?`@${username}`:t.account}</small></div>
              <button className="secondary-button" onClick={()=>navigate('profile')}><UserRound size={15}/>{t.profile}</button>
            </div>
            <div className="settings-block">
              <div className="settings-block-heading"><span><CompassIcon/>{t.navigationSection}</span></div>
              <div className="settings-navigation-list">
                <button onClick={()=>navigate('premium')}><Zap size={18}/><span>{t.premium}</span><ChevronRight size={16}/></button>
                <button onClick={()=>navigate('notifications')}><Bell size={18}/><span>{t.notifications}</span><ChevronRight size={16}/></button>
                <button onClick={()=>navigate('clinical')}><ShieldCheck size={18}/><span>{t.clinical}</span><ChevronRight size={16}/></button>
                <button onClick={()=>navigate('schedule')}><Clock3 size={18}/><span>{t.reminders}</span><ChevronRight size={16}/></button>
                <button onClick={()=>navigate('legal')}><BookOpen size={18}/><span>{t.legalTitle}</span><ChevronRight size={16}/></button>
                {isOwner&&<button onClick={()=>{navigate('admin');void refreshOwner();}}><Settings2 size={18}/><span>{t.admin}</span><ChevronRight size={16}/></button>}
              </div>
            </div>
            <div className="settings-block">
              <div className="settings-block-heading"><span><SlidersIcon/>{t.preferencesSection}</span></div>
              <div className="settings-fields">
                <div className="settings-field"><span><Sun size={16}/>{t.appearance}</span><InlineDropdown ariaLabel={t.appearance} value={theme} options={[{value:'light',label:t.light},{value:'dark',label:t.dark},{value:'black',label:t.black}]} onChange={value=>{setTheme(value as Theme);tap();}}/></div>
                <div className="settings-field"><span><Languages size={16}/>{t.language}</span><InlineDropdown ariaLabel={t.language} value={lang} options={[{value:'ar',label:'العربية'},{value:'en',label:'English'}]} onChange={value=>changeLanguage(value as Lang)}/></div>
                <div className="settings-field settings-field-wide"><span><Globe2 size={16}/>{t.timezone}</span><InlineDropdown ariaLabel={t.timezone} value={profile?.timezone||'UTC'} searchable searchPlaceholder={rtl?'ابحثي عن المنطقة الزمنية':'Search time zones'} options={timezoneOptions.map(zone=>({value:zone,label:zone}))} onChange={changeTimeZone} emptyLabel={t.noOptionsFound}/><button className="secondary-button timezone-detect" onClick={useDeviceTimeZone}><Globe2 size={15}/>{t.useDeviceTimeZone} · {deviceTimeZone}</button></div>
                <button className={`fullscreen-setting ${isTelegramFullscreen?'enabled':''}`} aria-pressed={isTelegramFullscreen} onClick={toggleTelegramFullscreen}><Maximize2 size={17}/><span>{t.fullscreen}</span><b>{isTelegramFullscreen?t.on:t.off}</b></button>
              </div>
            </div>
            <div className="settings-block">
              <div className="settings-block-heading"><span><ShieldCheck size={17}/>{t.supportSection}</span></div>
              <div className="support-actions">
                <a className="support-link" href={TELEGRAM_SUPPORT_URL} target="_blank" rel="noreferrer"><TelegramBrandIcon size={17}/><span>{t.openTelegram}</span><b>@{SUPPORT_USERNAME}</b><ExternalLink size={13}/></a>
                <a className="support-link" href={WHATSAPP_URL} target="_blank" rel="noreferrer"><WhatsAppBrandIcon size={17}/><span>{t.openWhatsapp}</span><b dir="ltr">+{WHATSAPP_NUMBER}</b><ExternalLink size={13}/></a>
                <a className="support-link" href={rtl?'/legal/terms-ar.html':'/legal/terms-en.html'} target="_blank" rel="noreferrer"><BookOpen size={17}/><span>{t.terms}</span><ExternalLink size={13}/></a>
                <a className="support-link" href={rtl?'/legal/privacy-ar.html':'/legal/privacy-en.html'} target="_blank" rel="noreferrer"><LockKeyhole size={17}/><span>{t.privacy}</span><ExternalLink size={13}/></a>
              </div>
            </div>
          </section>}

          {page==='premium'&&<section className="content-panel glass premium-panel">
            <div className="premium-hero">
              <div className="premium-brand-mark"><img src="/brand/rxora-mark.png" alt="RxORA"/></div>
              <div className="eyebrow">{t.premiumKicker}</div>
              <h1>{t.premiumTitle}</h1>
              <p>{t.premiumHint}</p>
            </div>

            {billing?.subscription&&<div className="subscription-strip glass"><BadgeCheck/><div><b>{t.subscription}</b><small>{billing.subscription.planSlug} · {t.expiry} {formatDate(billing.subscription.endsAt,lang,profile?.timezone)}</small></div></div>}
            {billing?.subscription?.autoRenew&&<button className="danger-button" disabled={working} onClick={cancelAutoRenew}>{t.cancelRenewal}</button>}

            {billing?.pricesPending&&<div className="premium-availability-note"><AlertTriangle size={17}/><span>{rtl?'أسعار الاشتراك غير معتمدة حالياً. لن يتم تفعيل الشراء حتى يحدد المالك السعر ويفعّل الخطة.':'Subscription prices are not configured yet. Purchasing stays disabled until the owner sets a price and activates a plan.'}</span></div>}

            <div className="plan-picker-heading">
              <div><span className="eyebrow">{t.planOptions}</span><h2>{t.choosePlan}</h2></div>
              <span className="plan-count">{plans.length}</span>
            </div>
            {plans.length>0?<div className="plan-grid" role="group" aria-label={t.choosePlan}>
              {plans.map(plan=><button type="button" key={plan.slug} aria-pressed={selectedPlan===plan.slug} className={`plan-card glass ${selectedPlan===plan.slug?'selected':''} ${!plan.active||!plan.configured?'unavailable':''}`} onClick={()=>{setSelectedPlan(plan.slug);setAutoRenew(false);tap();}}>
                <span className="plan-card-top"><b>{planName(plan,lang)}</b>{selectedPlan===plan.slug&&<span className="plan-check"><Check size={14}/></span>}</span>
                <span className="plan-price">{plan.priceStars!==null?`${plan.priceStars} ${t.stars}`:t.pricePending}</span>
                <small>{plan.durationValue>0?`${plan.durationValue} ${plan.durationUnit==='month'?(rtl?'شهر':'month(s)'):(rtl?'يوم':'day(s)')}`:t.duration}</small>
                <span className={`plan-status ${plan.active&&plan.configured?'ready':''}`}>{plan.active&&plan.configured?t.configuredPlan:t.notConfigured}</span>
              </button>)}
            </div>:<div className="empty-state"><CreditCard size={26}/><b>{t.noPlans}</b></div>}

            {selected&&<div className="plan-detail-card glass">
              <div className="plan-detail-heading">
                <div><span className="eyebrow">{t.selectedPlanLabel}</span><h2>{planName(selected,lang)}</h2><small>{selected.durationValue>0?`${selected.durationValue} ${selected.durationUnit==='month'?(rtl?'شهر':'month(s)'):(rtl?'يوم':'day(s)')}`:t.duration}</small></div>
                <div className="plan-price-stack"><small>{t.planTotal}</small><strong>{selected.priceStars!==null?`${selected.priceStars} ${t.stars}`:t.pricePending}</strong></div>
              </div>
              <div className="plan-detail-facts">
                <span>{t.duration}<b>{selected.durationValue>0?`${selected.durationValue} ${selected.durationUnit==='month'?(rtl?'شهر':'months'):(rtl?'يوم':'days')}`:'—'}</b></span>
                <span>{t.planAvailability}<b className={selected.active&&selected.configured?'available-text':'unavailable-text'}>{selected.active&&selected.configured?t.configuredPlan:t.notConfigured}</b></span>
                <span>{rtl?'التجديد التلقائي':'Auto-renewal'}<b>{selected.allowRecurring&&selected.durationUnit==='month'&&selected.durationValue===1?(rtl?'اختياري':'Optional'):(rtl?'غير متاح':'Not available')}</b></span>
              </div>
              <div className="plan-accordion-list">
                <details className="plan-accordion"><summary><span><Sparkles size={16}/>{t.included}</span><ChevronDown size={16}/></summary><p>{(rtl?selected.descriptionAr:selected.descriptionEn)?.trim()||t.planDescriptionUnavailable}</p></details>
                <details className="plan-accordion"><summary><span><Activity size={16}/>{t.usageLimits}</span><ChevronDown size={16}/></summary><p>{t.usageLimitsUnavailable}</p></details>
                <details className="plan-accordion"><summary><span><ShieldCheck size={16}/>{t.planTerms}</span><ChevronDown size={16}/></summary><p><a href={rtl?'/legal/terms-ar.html':'/legal/terms-en.html'} target="_blank" rel="noreferrer">{t.terms}</a> · <a href={rtl?'/legal/subscription-policy-ar.html':'/legal/subscription-policy-en.html'} target="_blank" rel="noreferrer">{rtl?'سياسة الاشتراك':'Subscription policy'}</a></p></details>
                <details className="plan-accordion"><summary><span><LockKeyhole size={16}/>{t.privacyDetails}</span><ChevronDown size={16}/></summary><p><a href={rtl?'/legal/privacy-ar.html':'/legal/privacy-en.html'} target="_blank" rel="noreferrer">{t.privacy}</a></p></details>
                <details className="plan-accordion"><summary><span><HeartPulse size={16}/>{t.medicalDetails}</span><ChevronDown size={16}/></summary><p><a href={rtl?'/legal/medical-safety-ar.html':'/legal/medical-safety-en.html'} target="_blank" rel="noreferrer">{t.safety}</a></p></details>
                <details className="plan-accordion"><summary><span><CreditCard size={16}/>{t.paymentDetails}</span><ChevronDown size={16}/></summary><p>{t.starsPaymentInfo} {t.starsOnly} · <a href={rtl?'/legal/refund-policy-ar.html':'/legal/refund-policy-en.html'} target="_blank" rel="noreferrer">{rtl?'سياسة الاسترداد':'Refund policy'}</a></p></details>
              </div>
            </div>}

            {selected?.active&&selected.configured&&selected.allowRecurring&&selected.durationUnit==='month'&&selected.durationValue===1&&<label className="check-row premium-renewal-check"><input type="checkbox" checked={autoRenew} onChange={e=>setAutoRenew(e.target.checked)}/><span>{t.autoRenew}</span></label>}

            {selected&&(!tg?.MainButton||!selected.active||!selected.configured)&&<div className="premium-action-area">
              <button className="primary-button full premium-buy-button" disabled={!selected.active||!selected.configured||working} onClick={buySelectedPlan}><CreditCard size={18}/>{working?t.loading:(selected.active&&selected.configured?t.buy+(selected.priceStars!==null?` · ${selected.priceStars} ${t.stars}`:''):t.planNotReady)}</button>
              <p className="micro-note center-note">{t.starsOnly}</p>
            </div>}

            <div className="redeem-card glass"><button className="accordion-head" aria-expanded={showRedeem} onClick={()=>setShowRedeem(v=>!v)}><span><KeyRoundIcon/>{t.redeem}</span><ChevronDown className={showRedeem?'rotated':''}/></button>{showRedeem&&<><div className="redeem-row"><input value={redeemCode} onChange={e=>setRedeemCode(e.target.value)} placeholder={t.codePlaceholder} autoCapitalize="characters"/><button className="paste-button" onClick={pasteCode}><Clipboard size={15}/>{t.paste}</button></div><button className="primary-button full" disabled={!redeemCode.trim()||working} onClick={redeem}>{working?t.loading:t.activate}</button><p className="micro-note">{t.supportCode}</p></>}</div>
            <a className="support-code-cta" href={supportRequestUrl} target="_blank" rel="noreferrer">
              <span className="support-code-cta-icon"><MessageCircle size={19}/></span>
              <span className="support-code-cta-copy"><b>{t.supportCodeCta}</b><small>{t.supportCodeCtaHint}</small></span>
              <ArrowUpRight size={17} className="support-code-cta-arrow"/>
            </a>
            <p className="support-code-eligibility">{t.supportCodeEligibility}</p>
            <div className="support-actions"><a className="support-link" href={TELEGRAM_SUPPORT_URL} target="_blank" rel="noreferrer"><TelegramBrandIcon size={17}/>{t.openTelegram}<b>@{SUPPORT_USERNAME}</b><ExternalLink size={14}/></a><a className="support-link" href={WHATSAPP_URL} target="_blank" rel="noreferrer"><WhatsAppBrandIcon size={17}/>{t.openWhatsapp}<b dir="ltr">+{WHATSAPP_NUMBER}</b><ExternalLink size={14}/></a></div>
          </section>}

          {page==='profile'&&<section className="content-panel glass profile-panel">
            <div className="profile-heading">
              <div className="eyebrow"><UserRound size={14}/> ACCOUNT CENTER</div>
              <h1>{t.profileTitle}</h1>
            </div>
            <div className="profile-card profile-id-card glass">
              <div className="profile-avatar">{showAvatar?<img src={avatarUrl} alt="Telegram profile" referrerPolicy="no-referrer" onError={()=>setAvatarFailed(true)}/>:<UserRound size={29}/>}</div>
              <div className="profile-identity-copy"><b>{displayName}</b><small>{username?`@${username}`:'Telegram'}</small>{showTelegramId&&!demoMode&&<small className="profile-telegram-id" dir="ltr">ID: {profile?.telegramId}</small>}{demoMode&&<small className="profile-telegram-id">{rtl?'معاينة محلية':'Local preview'}</small>}</div>
              <span className="profile-verified-mark" aria-label={demoMode ? (rtl?'حساب تجريبي':'Demo account') : 'Telegram account'}><BadgeCheck size={21}/></span>
              {!demoMode&&<button className="icon-button" onClick={()=>void copyMyTelegramId()} aria-label={t.copyTelegramId} title={t.copyTelegramId}><Copy size={16}/></button>}
            </div>
            <div className="profile-preferences">
              <div className="preference-field"><span>{t.timezone}</span><InlineDropdown ariaLabel={t.timezone} value={profile?.timezone||'UTC'} searchable searchPlaceholder={rtl?'ابحثي عن المنطقة الزمنية':'Search time zones'} options={timezoneOptions.map(zone=>({value:zone,label:zone}))} onChange={changeTimeZone} emptyLabel={t.noOptionsFound}/></div>
              <button className="secondary-button timezone-detect" onClick={useDeviceTimeZone}><Globe2 size={16}/>{t.useDeviceTimeZone} · {deviceTimeZone}</button>
            </div>
            <div className="profile-account-list">
              <div className="profile-account-row"><Globe2 size={19}/><span>{t.timezone}</span><b>{profile?.timezone||'UTC'}</b></div>
              <div className="profile-account-row"><BadgeCheck size={19}/><span>{t.subscription}</span><b>{billing?.subscription?billing.subscription.planSlug:'Free'}</b></div>
            </div>
            <div className="profile-legal-block">
              <div className="profile-block-label">{rtl?'المعلومات والسياسات':'INFORMATION & POLICIES'}</div>
              <div className="profile-legal-links">
                <a href={rtl?'/legal/terms-ar.html':'/legal/terms-en.html'} target="_blank" rel="noreferrer"><BookOpen size={15}/>{t.terms}<ExternalLink size={12}/></a>
                <a href={rtl?'/legal/privacy-ar.html':'/legal/privacy-en.html'} target="_blank" rel="noreferrer"><LockKeyhole size={15}/>{t.privacy}<ExternalLink size={12}/></a>
                <a href={rtl?'/legal/medical-safety-ar.html':'/legal/medical-safety-en.html'} target="_blank" rel="noreferrer"><ShieldCheck size={15}/>{t.safety}<ExternalLink size={12}/></a>
              </div>
            </div>
            <div className="profile-support-block">
              <div className="profile-block-label">{rtl?'الدعم والمساعدة':'SUPPORT'}</div>
              <div className="support-actions">
                <a className="support-link" href={TELEGRAM_SUPPORT_URL} target="_blank" rel="noreferrer"><TelegramBrandIcon size={17}/><span>{rtl?'الدعم عبر Telegram':'Telegram support'}</span><b>@{SUPPORT_USERNAME}</b><ExternalLink size={13}/></a>
                <a className="support-link" href={WHATSAPP_URL} target="_blank" rel="noreferrer"><WhatsAppBrandIcon size={17}/><span>{t.openWhatsapp}</span><b dir="ltr">+{WHATSAPP_NUMBER}</b><ExternalLink size={13}/></a>
              </div>
            </div>
            <div className="profile-account-actions">
              {isOwner&&<button className="admin-button" onClick={()=>{navigate('admin');void refreshOwner();}}><ShieldCheck size={16}/>{t.admin}</button>}
              <button className="danger-button profile-delete-button" disabled={working} onClick={deleteData}><LockKeyhole size={16}/>{t.deleteData}</button>
            </div>
          </section>}

          {page==='legal'&&<section className="content-panel glass"><div className="eyebrow"><ShieldCheck size={14}/> TRUST CENTER</div><h1>{t.legalTitle}</h1><p>{t.legalHint}</p><div className="legal-list"><a href={rtl?'/legal/terms-ar.html':'/legal/terms-en.html'} target="_blank" rel="noreferrer"><BookOpen/>{t.terms}<ArrowUpRight/></a><a href={rtl?'/legal/privacy-ar.html':'/legal/privacy-en.html'} target="_blank" rel="noreferrer"><LockKeyhole/>{t.privacy}<ArrowUpRight/></a><a href={rtl?'/legal/medical-safety-ar.html':'/legal/medical-safety-en.html'} target="_blank" rel="noreferrer"><ShieldCheck/>{t.safety}<ArrowUpRight/></a><a href="https://core.telegram.org/bots/payments-stars" target="_blank" rel="noreferrer"><CreditCard/>Telegram Stars payments<ArrowUpRight/></a></div></section>}

          {page==='admin'&&isOwner&&<section className="content-panel glass owner-panel">
            <div className="eyebrow"><ShieldCheck size={14}/> OWNER ONLY</div><h1>{t.ownerTitle}</h1><p>{t.ownerHint}</p>
            <div className="owner-tabs">{(['operations','plans','payments','codes','emoji','ai'] as const).map(tab=><button className={ownerTab===tab?'active':''} key={tab} onClick={()=>{setOwnerTab(tab);if(tab==='ai')void refreshAiModels();else void refreshOwner();}}>{tab==='ai'?(rtl?'نماذج الذكاء الاصطناعي':'AI models'):t[tab==='operations'?'operationsTab':tab==='plans'?'plansTab':tab==='payments'?'paymentsTab':tab==='codes'?'codesTab':'emojiTab']}</button>)}</div>
            <button className="refresh-button" disabled={working||aiBusy} onClick={()=>ownerTab==='ai'?void refreshAiModels():void refreshOwner()}><Activity size={15}/>{t.refresh}</button>
            {ownerTab==='operations'&&<div className="admin-stats">{Object.entries(adminStats||{}).map(([key,value])=><div className="admin-stat glass" key={key}><small>{key.replace(/([A-Z])/g,' $1')}</small><strong>{String(value)}</strong></div>)}</div>}
            {ownerTab==='plans'&&<div className="admin-plan-list">{(adminRecords?.plans||plans).map(plan=><form className="admin-plan glass" key={plan.slug} onSubmit={e=>{e.preventDefault();void updatePlan(plan,e.currentTarget);}}><b>{planName(plan,lang)} <small>({plan.slug})</small></b><label>{t.planPrice}<input name="priceStars" type="number" min="1" max="10000" defaultValue={plan.priceStars??''} placeholder="TBD"/></label><label>{t.duration}<input name="durationValue" type="number" min="1" max="1200" defaultValue={plan.durationValue||''}/></label>{plan.slug==='custom'&&<div className="admin-dropdown-field"><span>{rtl?'وحدة المدة':'Duration unit'}</span><InlineDropdown name="durationUnit" ariaLabel={rtl?'وحدة المدة':'Duration unit'} defaultValue={plan.durationUnit} options={[{value:'day',label:rtl?'أيام':'Days'},{value:'month',label:rtl?'أشهر':'Months'}]}/></div>}<label className="toggle"><input name="active" type="checkbox" defaultChecked={plan.active}/>{t.planEnabled}</label>{plan.durationUnit==='month'&&plan.durationValue===1&&<label className="toggle"><input name="allowRecurring" type="checkbox" defaultChecked={plan.allowRecurring}/>{t.recurring}</label>}<button className="secondary-button" type="submit" disabled={working}>{t.save}</button></form>)}</div>}
            {ownerTab==='payments'&&<div className="admin-table">{(adminRecords?.payments||[]).map(payment=><div className="admin-record glass" key={payment.id}><div><b>#{payment.id} · {payment.amountStars} XTR</b><small>User {payment.tgId} · {payment.planSlug} · {payment.status}</small></div>{payment.status==='paid'&&payment.telegramChargeId&&<button className="danger-small" disabled={working} onClick={()=>void refundPayment(payment.id)}>{t.refund}</button>}</div>)}</div>}
            {ownerTab==='codes'&&<div className="code-admin glass"><h3>{t.issueCode}</h3><label>{t.targetId}<input value={targetId} onChange={e=>setTargetId(e.target.value)} inputMode="numeric" placeholder="Telegram user ID"/></label><div className="admin-dropdown-field"><span>{t.issuePlan}</span><InlineDropdown ariaLabel={t.issuePlan} value={issuePlanSlug} options={(adminRecords?.plans||plans).map(plan=>({value:plan.slug,label:`${planName(plan,lang)} (${plan.durationValue||'—'} ${plan.durationUnit})`}))} onChange={setIssuePlanSlug}/></div><div className="admin-dropdown-field"><span>{t.codePurpose}</span><InlineDropdown ariaLabel={t.codePurpose} value={purpose} options={[{value:'complimentary',label:rtl?'مجاني':'Complimentary'},{value:'beta_access',label:rtl?'وصول تجريبي':'Beta access'},{value:'goodwill',label:rtl?'مجاملة':'Goodwill'},{value:'service_recovery',label:rtl?'معالجة مشكلة خدمة':'Service recovery'},{value:'internal_test',label:rtl?'اختبار داخلي':'Internal test'}]} onChange={setPurpose}/></div><label>{t.validity}<input type="number" min="1" max="8760" value={validHours} onChange={e=>setValidHours(e.target.value)}/></label><button className="primary-button" disabled={!targetId||working} onClick={issueCode}>{t.issue}</button>{issuedCode&&<div className="issued-code"><b>{issuedCode}</b><button onClick={()=>navigator.clipboard?.writeText(issuedCode)}><Copy size={15}/>{t.copyCode}</button><small>{t.codeGenerated}</small></div>}<p className="micro-note">{t.supportCode}</p><div className="admin-table">{(adminRecords?.activationCodes||[]).map(code=><div className="admin-record glass" key={code.id}><div><b>#{code.id} · {code.planSlug} · {code.status}</b><small>Telegram {code.boundTelegramId} · {code.purpose} · expires {formatDate(code.expiresAt,lang,profile?.timezone)}</small></div>{code.status==='issued'&&<button className="danger-small" disabled={working} onClick={()=>void revokeCode(code.id)}>Revoke</button>}</div>)}</div></div>}
            {ownerTab==='emoji'&&<div className="emoji-admin"><p>{t.emojiInbox}</p><p className="micro-note">{t.emojiLimit}</p>{emojiAssets.map(item=><div className="admin-record glass" key={item.id}><div><b>{item.fallbackEmoji} · {item.label}</b><small>{item.customEmojiId}</small></div><button className="secondary-button" onClick={()=>void toggleEmoji(item)}>{item.active?'Disable':'Enable'}</button></div>)}</div>}
            {ownerTab==='ai'&&<div className="ai-admin">
               <div className="admin-record glass" style={{display:'block'}}>
                 <div className="ai-model-copy"><b>{rtl?'دليل مزوّدي الذكاء الاصطناعي':'AI provider directory'} · {providerDirectory.length}</b><small>{rtl?'قائمة واسعة لمزوّدين وخدمات مرشّحة. العناصر غير المدمجة معلوماتية فقط ولا يمكن استخدامها أو إدخال مفاتيحها بعد.':'A broad research directory. Directory-only entries are informational and cannot accept keys or be used for chat until an adapter is separately implemented.'}</small><small>{rtl?'بيانات العروض المجانية من مصدر مجتمعي بتاريخ نوفمبر 2026 عند توفرها؛ لا تثبت خطة حسابك أو استحقاقك.':'Free-offer notes, where present, come from a November 2026 community snapshot; they do not prove your account plan or entitlement.'}</small></div>
                 <div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:12}}>
                   <input aria-label={rtl?'البحث عن مزوّد':'Search providers'} value={providerDirectorySearch} onChange={e=>{const value=e.target.value;setProviderDirectorySearch(value);void refreshProviderDirectory(value).catch((error:any)=>setAiGatewayError(error.message||'Directory search failed.'));}} placeholder={rtl?'ابحثي عن مزوّد أو خدمة':'Search provider or service'} style={{flex:'1 1 180px',minWidth:0}} />
                   <button className="secondary-button" disabled={aiBusy} onClick={()=>void refreshProviderDirectory()}>{rtl?'تحديث الدليل':'Refresh directory'}</button>
                 </div>
                 <div style={{display:'grid',gap:8,marginTop:10}}>
                   <form onSubmit={e=>{e.preventDefault();void saveOpenRouterConnection();}} style={{display:'flex',gap:8,flexWrap:'wrap'}}>
                     <input type="password" autoComplete="new-password" value={openRouterApiKey} onChange={e=>setOpenRouterApiKey(e.target.value)} minLength={8} maxLength={1024} placeholder={rtl?'الصقي مفتاح OpenRouter لحفظ اتصال مشفّر':'Paste OpenRouter API key to save an encrypted connection'} style={{flex:'1 1 220px',minWidth:0}} />
                     <button className="secondary-button" type="submit" disabled={aiBusy||!openRouterApiKey.trim()}>{rtl?'حفظ اتصال OpenRouter':'Save OpenRouter connection'}</button>
                   </form>
                   <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
                     <select value={openRouterConnectionId} onChange={e=>setOpenRouterConnectionId(e.target.value)} disabled={aiBusy} style={{flex:'1 1 220px',minWidth:0}}>
                       <option value="">{rtl?'اختاري اتصال OpenRouter محفوظ':'Choose a saved OpenRouter connection'}</option>
                       {providerConnections.filter(item=>item.provider==='openrouter').map(item=><option key={item.id} value={item.id}>{item.id} · {item.connectionStatus}</option>)}
                     </select>
                     <button className="primary-button" disabled={aiBusy||aiGatewayStatus!=='online'||!openRouterConnectionId} onClick={()=>void syncOpenRouterPublicCatalog()}>{rtl?'مزامنة كتالوج OpenRouter':'Sync OpenRouter catalog'}</button>
                   </div>
                   <small className="micro-note">{rtl?'يُستخدم المفتاح المحفوظ لاكتشاف الكتالوج فقط؛ لا تُرسل طلبات توليد ولا تُنشأ صلاحيات مجانية من الأسعار العامة.':'The saved key is used for model-list discovery only; no generation request is sent and public prices do not grant free entitlement.'}</small>
                 </div>
                 {catalogSyncResult&&<p className="micro-note" role="status">{catalogSyncResult}</p>}
                 <div style={{borderTop:'1px solid var(--border)',marginTop:14,paddingTop:14}}>
                   <b>{rtl?'اكتشاف نماذج Together AI':'Together AI model discovery'}</b>
                   <form onSubmit={e=>{e.preventDefault();void saveTogetherConnection();}} style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:10}}>
                     <input type="password" autoComplete="new-password" value={togetherApiKey} onChange={e=>setTogetherApiKey(e.target.value)} minLength={8} maxLength={1024} placeholder={rtl?'الصقي مفتاح Together لحفظ اتصال مشفّر':'Paste Together API key to save an encrypted connection'} style={{flex:'1 1 220px',minWidth:0}} />
                     <button className="secondary-button" type="submit" disabled={aiBusy||!togetherApiKey.trim()}>{rtl?'حفظ اتصال Together':'Save Together connection'}</button>
                   </form>
                   <div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:8}}>
                     <select value={togetherConnectionId} onChange={e=>setTogetherConnectionId(e.target.value)} disabled={aiBusy} style={{flex:'1 1 220px',minWidth:0}}>
                       <option value="">{rtl?'اختاري اتصال Together محفوظ':'Choose a saved Together connection'}</option>
                       {providerConnections.filter(item=>item.provider==='together').map(item=><option key={item.id} value={item.id}>{item.id} · {item.connectionStatus}</option>)}
                     </select>
                     <button className="primary-button" disabled={aiBusy||aiGatewayStatus!=='online'||!togetherConnectionId} onClick={()=>void syncTogetherModelCatalog()}>{rtl?'مزامنة كتالوج Together':'Sync Together catalog'}</button>
                   </div>
                   <small className="micro-note">{rtl?'يستخدم الاتصال المحفوظ لاكتشاف قائمة النماذج فقط عبر واجهة GET /v1/models؛ لا تُرسل طلبات توليد ولا تُنشأ صلاحيات وصول أو مجانية من نتيجة الاكتشاف.':'Uses the encrypted connection for GET /v1/models catalog discovery only. No generation request is sent, and discovery does not create access or free-entitlement evidence.'}</small>
                   {togetherCatalogSyncResult&&<p className="micro-note" role="status">{togetherCatalogSyncResult}</p>}
                 </div>
                 <div style={{borderTop:'1px solid var(--border)',marginTop:14,paddingTop:14}}>
                   <b>{rtl?'ربط حساب Cloudflare Workers AI':'Cloudflare Workers AI account connection'}</b>
                   <form onSubmit={e=>{e.preventDefault();void saveCloudflareConnection();}} style={{display:'grid',gap:8,marginTop:10}}>
                     <select value={cloudflareConnectionId} onChange={e=>setCloudflareConnectionId(e.target.value)} disabled={aiBusy}>
                       <option value="">{rtl?'إنشاء اتصال Cloudflare جديد':'Create a new Cloudflare connection'}</option>
                       {providerConnections.filter(item=>item.provider==='cloudflare').map(item=><option key={item.id} value={item.id}>{item.id} · {item.accountContextConfigured?(rtl?'الحساب محفوظ':'Account configured'):(rtl?'الحساب غير مكتمل':'Account context missing')}</option>)}
                     </select>
                     <input type="password" aria-label={rtl?'رمز Cloudflare API':'Cloudflare API token'} autoComplete="new-password" value={cloudflareApiKey} onChange={e=>setCloudflareApiKey(e.target.value)} minLength={8} maxLength={1024} placeholder={rtl?'الصقي Cloudflare API Token':'Paste Cloudflare API token'} />
                     <input aria-label={rtl?'معرّف حساب Cloudflare':'Cloudflare account ID'} value={cloudflareAccountId} onChange={e=>setCloudflareAccountId(e.target.value)} maxLength={32} autoCapitalize="none" spellCheck={false} placeholder={rtl?'Cloudflare Account ID (32 خانة hex)':'Cloudflare Account ID (32 hex characters)'} />
                     <button className="secondary-button" type="submit" disabled={aiBusy||!cloudflareApiKey.trim()||!/^[a-fA-F0-9]{32}$/.test(cloudflareAccountId)}>{rtl?'حفظ اتصال Cloudflare مشفّراً':'Save encrypted Cloudflare connection'}</button>
                   </form>
                   <small className="micro-note">{rtl?'يُخزّن معرّف الحساب ومفتاح API مشفّرين داخل Worker ولا يظهران في قائمة الاتصالات. هذه الخطوة تحفظ سياق الحساب فقط؛ اكتشاف النماذج يبقى معطّلاً إلى أن يُثبت مخطط استجابة Cloudflare الرسمي.':'The Worker encrypts both the account ID and API token; neither is returned in connection lists. This saves account context only. Model discovery remains disabled until Cloudflare documents or verifies the model-item response schema.'}</small>
                 </div>
                 <div className="admin-table" style={{marginTop:12}}>
                   {providerDirectory.map(item=><div className="admin-record" key={item.id}>
                     <div className="ai-model-copy"><b>{item.name}</b><small>{item.integrationState==='directory_only'?(rtl?'غير مدمج بعد':'Directory only — not integrated'):item.integrationState==='chat_and_provider_catalog'?(rtl?'محادثة واكتشاف كتالوج':'Chat + provider catalog discovery'):item.integrationState==='chat_and_public_catalog'?(rtl?'محادثة وكتالوج عام':'Chat + public catalog'): (rtl?'محادثة فقط':'Chat adapter only')} · {item.compatibility}</small><small>{item.offerSummary}</small></div>
                     <a href={item.sourceUrl} target="_blank" rel="noreferrer" className="support-link"><ExternalLink size={14}/>{rtl?'المصدر':'Source'}</a>
                   </div>)}
                   {providerDirectory.length===0&&<div className="empty-state"><b>{rtl?'لا توجد نتائج':'No providers match this search'}</b></div>}
                 </div>
                 <div className="admin-table" style={{marginTop:12}}>{providerDirectorySources.map(source=><div className="admin-record" key={source.id}><div className="ai-model-copy"><b>{source.name} · {source.license}</b><small>{source.role}</small><small>{source.snapshot}</small></div><a href={source.url} target="_blank" rel="noreferrer" className="support-link"><ExternalLink size={14}/>{rtl?'فتح المصدر':'Open source'}</a></div>)}</div>
               </div>
               <div className="admin-record glass ai-gateway-status">
                <div><b>{rtl?'بوابة الذكاء الاصطناعي':'AI Gateway'} · {aiGatewayStatus==='online'?(rtl?'متصل':'Online'):aiGatewayStatus==='offline'?(rtl?'غير متصل':'Unavailable'):(rtl?'لم يُفحص':'Not checked')}</b><small>{rtl?'المحادثة التعليمية العامة مفعّلة مع حماية الخصوصية وحدود الاستخدام.':'General educational chat is enabled with privacy warnings and usage limits.'}</small></div>
                <button className="secondary-button" disabled={aiBusy} onClick={()=>void refreshAiModels()}>{rtl?'فحص':'Check'}</button>
              </div>
              <div className="admin-record glass ai-policy-row">
                <div><b>{rtl?'السماح اليدوي بالنماذج المدفوعة أو غير المؤكدة التكلفة':'Allow paid or cost-unknown models'}</b><small>{rtl?'مغلق افتراضياً. يلزم تفعيله لاختبار أو تفعيل النماذج التي لا يستطيع RxORA التحقق من كونها مجانية، مثل Groq. عند الإغلاق تُعطّل هذه النماذج.':'Off by default. Required to test or activate providers whose account billing tier RxORA cannot verify, including Groq. Turning this off deactivates those models.'}</small></div>
                <label className="ai-policy-switch"><input type="checkbox" checked={allowPaidModels} disabled={aiBusy} onChange={e=>void updatePaidModelsPolicy(e.target.checked)}/><span>{allowPaidModels?(rtl?'مسموح':'Allowed'):(rtl?'محظور':'Blocked')}</span></label>
              </div>
              <div className="admin-record glass ai-policy-row">
                <div><b>{rtl?'السماح بها كبدائل تلقائية':'Allow paid/unknown automatic fallbacks'}</b><small>{rtl?'اختياري ومغلق افتراضياً. عند تفعيله، إذا وصل النموذج الأساسي إلى حد الاستخدام أو توقف، يمكن تجربة نموذج آخر مختبَر ومفعّل، مع تفضيل مزوّد مختلف. قد تُحتسب تكلفة على بعض المزوّدين.':'Optional and off by default. If the primary model hits a quota or fails, another tested and active model may be tried in the same request, preferring a different provider. Some providers may charge for use.'}</small></div>
                <label className="ai-policy-switch"><input type="checkbox" checked={allowPaidFallbacks} disabled={aiBusy||!allowPaidModels} onChange={e=>void updatePaidFallbackPolicy(e.target.checked)}/><span>{allowPaidFallbacks?(rtl?'مفعّل':'Enabled'):(rtl?'متوقف':'Off')}</span></label>
              </div>
              <div className="admin-record glass ai-policy-row">
                <div><b>{rtl?'فتح نماذج Premium للجميع':'Owner override: unlock Premium models globally'}</b><small>{rtl?'مغلق افتراضياً. عند تفعيله تصبح كل النماذج المصنفة Premium متاحة للجميع. فتحها للمشتركين فقط يحتاج ربط اشتراك موثّق من الخادم، وسيُضاف منفصلاً.':'Off by default. When enabled, all Premium-tagged models become available to every user. Subscriber-only unlock requires a signed server-side subscription entitlement and is a separate follow-up.'}</small></div>
                <label className="ai-policy-switch"><input type="checkbox" checked={allowPremiumModels} disabled={aiBusy} onChange={e=>void updatePremiumAccessPolicy(e.target.checked)}/><span>{allowPremiumModels?(rtl?'مفتوح للجميع':'Globally open'):(rtl?'مقفل':'Locked')}</span></label>
              </div>
              {aiGatewayError&&<div className="ai-message error" role="alert">{aiGatewayError}</div>}
              {aiGatewayNotice&&<div className="ai-message success" role="status">{aiGatewayNotice}</div>}
              <form className="admin-plan glass ai-model-form" onSubmit={e=>{e.preventDefault();void saveAiModel(e.currentTarget);}}>
                <b>{rtl?'إضافة نموذج جديد':'Add an AI model'}</b>
                <label>{rtl?'المزوّد':'Provider'}
                  <select name="provider" value={aiProvider} onChange={e=>{const next=AI_PROVIDER_OPTIONS.find(item=>item.id===e.target.value);if(next){setAiProvider(next.id);setAiModelLabel(next.label);setAiModelId(next.example);}}}>
                    {AI_PROVIDER_OPTIONS.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
                  </select>
                </label>
                <label>{rtl?'اختيار نموذج جاهز':'Quick model preset'}
                  <select defaultValue="" onChange={e=>{const preset=AI_MODEL_PRESETS.find(item=>item.provider===aiProvider&&item.modelId===e.target.value);if(preset){setAiModelLabel(preset.label);setAiModelId(preset.modelId);setAiBillingTier(preset.billingTier);setAiAccessTier('free');}}}>
                    <option value="" disabled>{rtl?'اختاري نموذجاً جاهزاً':'Choose a model preset'}</option>
                    {AI_MODEL_PRESETS.filter(item=>item.provider===aiProvider).map(item=><option key={item.modelId} value={item.modelId}>{item.label}</option>)}
                  </select>
                </label>
                <label>{rtl?'تصنيف تكلفة المزوّد':'Provider billing tier'}
                  <select name="billingTier" value={aiBillingTier} onChange={e=>setAiBillingTier(e.target.value as 'free'|'paid')}>
                    <option value="free">{rtl?'مجاني ضمن حصة الحساب':'Free quota verified for this account'}</option>
                    <option value="paid">{rtl?'مدفوع أو غير مؤكد':'Paid or cost-unknown'}</option>
                  </select>
                </label>
                <label>{rtl?'إتاحة النموذج للمستخدمين':'User access tier'}
                  <select name="accessTier" value={aiAccessTier} onChange={e=>setAiAccessTier(e.target.value as 'free'|'premium')}>
                    <option value="free">{rtl?'مجاني للجميع':'Free for all users'}</option>
                    <option value="premium">{rtl?'Premium — مقفول':'Premium — locked'}</option>
                  </select>
                </label>
                <p className="micro-note">{rtl?'تصنيف التكلفة يحدد من يدفع للمزوّد. وتصنيف الوصول يحدد من يستطيع استخدام النموذج داخل RxORA. لا تختاري مجاني إلا إذا تحققتِ من خطة مفتاح المزوّد وحدوده.':'Provider billing determines whether the upstream API may charge you. User access determines who can use the model in RxORA. Mark Free only after verifying the key/project quota and terms.'}</p>
                <label>{rtl?'اسم العرض':'Display name'}<input name="label" value={aiModelLabel} onChange={e=>setAiModelLabel(e.target.value)} maxLength={60} required/></label>
                <label>{rtl?'معرّف النموذج لدى المزوّد':'Provider model ID'}<input name="modelId" value={aiModelId} onChange={e=>setAiModelId(e.target.value)} maxLength={120} required autoCapitalize="off" autoCorrect="off"/></label>
                <label>{rtl?'مفتاح API':'Provider API key'}<input name="apiKey" type="password" autoComplete="new-password" required minLength={8} maxLength={1024} placeholder={rtl?'يُحفظ مشفّراً ولا يظهر مرة أخرى':'Encrypted on save; never shown again'}/></label>
                <p className="micro-note">{rtl?'المفاتيح تُرسل عبر HTTPS وتُشفّر داخل Worker قبل تخزينها. لا تضعي المفتاح في ملفات التطبيق.':'Keys are sent over HTTPS and encrypted inside the Worker before storage. Never put a provider key in app files.'}</p>
                {aiProvider==='openrouter'&&<p className="micro-note">{rtl?'النماذج المجانية تستخدم مفتاح OpenRouter نفسه؛ حدود :free الحالية 50 طلباً يومياً و20 طلباً بالدقيقة، وقد تُحتسب المحاولات الفاشلة.':'OpenRouter free variants reuse one key. Current :free limits are 50 requests/day and 20/minute; failed attempts may count.'}</p>}
                {aiProvider==='zai'&&<p className="micro-note">{rtl?'GLM-4.7-Flash وGLM-4.5-Flash مدرجان مجاناً في تسعير Z.AI الحالي؛ حد الاستخدام العددي غير منشور، فراجعي لوحة Usage.':'GLM-4.7-Flash and GLM-4.5-Flash are listed at $0 in current Z.AI pricing; the numeric free allowance is not published, so monitor Usage.'}</p>}
                {aiProvider==='cloudflare'&&<p className="micro-note">{rtl?'يتطلب سر Worker الاختياري CLOUDFLARE_ACCOUNT_ID ورمز API بصلاحية Workers AI: Read. الخطة المجانية تشمل 10,000 Neurons يومياً؛ بعد استنفادها تفشل الطلبات حتى إعادة الضبط، بينما قد تُحتسب تكلفة إضافية على Workers Paid.':'Requires the optional Worker secret CLOUDFLARE_ACCOUNT_ID and an API token with Workers AI: Read. Workers Free includes 10,000 Neurons/day and requests fail when exhausted; Workers Paid bills usage above that allowance at $0.011 per 1,000 Neurons.'}</p>}
                <button className="primary-button" type="submit" disabled={aiBusy||aiGatewayStatus!=='online'}>{aiBusy?(rtl?'جارٍ التنفيذ…':'Working…'):(rtl?'حفظ النموذج':'Save model')}</button>
              </form>
              <div className="ai-model-list">
                <h3>{rtl?'النماذج المسجلة':'Registered models'} · {aiModels.length}/20</h3>
                {aiModels.length===0?<div className="empty-state"><Bot size={24}/><b>{rtl?'لا توجد نماذج محفوظة':'No models configured'}</b><small>{rtl?'أضيفي نموذجاً ثم اختبري الاتصال قبل التفعيل.':'Add a model, then test it before activation.'}</small></div>:aiModels.map(model=><div className="admin-record glass ai-model-card" key={model.id}>
                  <div className="ai-model-copy"><b>{model.label} · {model.modelId}</b><small>{model.billingTier==='free'?'PROVIDER FREE QUOTA':'PROVIDER PAID / UNKNOWN'} · {model.accessTier==='free'?'USER ACCESS: FREE':'USER ACCESS: PREMIUM LOCKED'} · {model.providerLabel} · {model.keyConfigured?(rtl?'المفتاح محفوظ مشفّراً':'API key encrypted'):(rtl?'المفتاح غير متوفر':'Key unavailable')}</small><small>{model.isDefault?(rtl?'النموذج الافتراضي':'Default model'):model.active?(rtl?'مفعّل':'Active'):(rtl?'غير مفعّل':'Inactive')} · {model.lastTest?(model.lastTest.ok?(rtl?'آخر اختبار ناجح':'Last test passed'):(rtl?'آخر اختبار فاشل':'Last test failed')):(rtl?'لم يُختبر بعد':'Not tested yet')}</small>{model.lastTest?.latencyMs!==null&&model.lastTest?.latencyMs!==undefined&&<small>{model.lastTest.latencyMs} ms · {model.lastTest.checkedAt?new Date(model.lastTest.checkedAt).toLocaleString():''}</small>}{model.lastTest?.errorCode&&<small>{model.lastTest.errorCode}</small>}{(model.providerCooldownUntil||model.cooldownUntil)&&Date.parse(model.providerCooldownUntil||model.cooldownUntil||'')>Date.now()&&<small>{rtl?'المزوّد موقوف مؤقتاً حتى':'Provider cooldown until'} · {new Date(model.providerCooldownUntil||model.cooldownUntil||'').toLocaleString()}</small>}</div>
                  <div className="ai-tier-controls">
                    <label>{rtl?'تكلفة المزوّد':'Provider billing'}<select value={model.billingTier} disabled={aiBusy} onChange={e=>void updateAiModelTiers(model.id,{billingTier:e.target.value as 'free'|'paid'})}><option value="free">{rtl?'مجاني موثّق':'Free quota'}</option><option value="paid">{rtl?'مدفوع / غير مؤكد':'Paid / unknown'}</option></select></label>
                    <label>{rtl?'إتاحة المستخدم':'User access'}<select value={model.accessTier} disabled={aiBusy} onChange={e=>void updateAiModelTiers(model.id,{accessTier:e.target.value as 'free'|'premium'})}><option value="free">{rtl?'مجاني للجميع':'Free for all'}</option><option value="premium">Premium</option></select></label>
                  </div>
                  <div className="ai-model-actions">
                    <button className="secondary-button" disabled={aiBusy||(model.costTier==='paid'&&!allowPaidModels)} onClick={()=>void testAiModel(model.id)}>{rtl?'اختبار':'Test'}</button>
                    <button className="secondary-button" disabled={aiBusy||(model.costTier==='paid'&&!allowPaidModels)||(!model.active&&!model.lastTest?.ok)} onClick={()=>model.isDefault?void clearAiModelDefault(model.id):void setAiModelDefault(model.id)}>{model.isDefault?(rtl?'إزالة الافتراضي':'Unset default'):(rtl?'تعيين افتراضي':'Set default')}</button>
                    <button className="secondary-button" disabled={aiBusy||(model.costTier==='paid'&&!allowPaidModels)||(!model.active&&!model.lastTest?.ok)} onClick={()=>void toggleAiModel(model)}>{model.active?(rtl?'تعطيل':'Disable'):(rtl?'تفعيل':'Enable')}</button>
                    <button className="danger-small" disabled={aiBusy} onClick={()=>void deleteAiModel(model)}>{rtl?'حذف':'Delete'}</button>
                  </div>
                </div>)}
              </div>
              <p className="micro-note">{rtl?'لا يمكن تعيين نموذج افتراضي إلا بعد نجاح اختبار الاتصال خلال آخر 24 ساعة. تغيير إعدادات KV قد يحتاج وقتاً قصيراً للانتشار بين مواقع Cloudflare.':'A model can become default only after a successful connection test within 24 hours. KV configuration changes may take a short time to propagate across Cloudflare locations.'}</p>
            </div>}
          </section>}
        </main>
        </>
      )}

      {!pendingGate&&<>
        <footer className="bottom-nav glass">
          {nav.map(({id,icon:Icon,label})=><button key={id} className={page===id?'active':''} aria-current={page===id?'page':undefined} onClick={()=>navigate(id)}>{id==='assistant'?<span className="nav-ai-mark"><img src="/brand/rxora-mark.png" alt=""/></span>:<Icon size={19}/>}<small>{label}</small></button>)}
          <button className="add-nav-button" onClick={()=>navigate('scan')} aria-label={t.scan} title={t.scan}><Plus size={27}/></button>
        </footer>

      </>}


    </div>
  );
}



type InlineDropdownOption = { value: string; label: string };
type DropdownPosition = { top:number; left:number; width:number; maxHeight:number; placement:'above'|'below' };
function InlineDropdown({
  value, defaultValue, options, onChange, ariaLabel, searchable=false, searchPlaceholder='Search…',
  compact=false, name, emptyLabel='No options found'
}:{
  value?:string; defaultValue?:string; options:InlineDropdownOption[]; onChange?:(value:string)=>void; ariaLabel:string;
  searchable?:boolean; searchPlaceholder?:string; compact?:boolean; name?:string; emptyLabel?:string;
}) {
  const controlId = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionsRef = useRef<HTMLDivElement>(null);
  const [expanded,setExpanded] = useState(false);
  const [query,setQuery] = useState('');
  const [position,setPosition] = useState<DropdownPosition|null>(null);
  const [internalValue,setInternalValue] = useState(defaultValue || options[0]?.value || '');
  const currentValue = value ?? internalValue;
  const selected = options.find(option=>option.value===currentValue);
  const filtered = searchable && query.trim()
    ? options.filter(option=>option.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
    : options;
  const listId = `inline-options-${controlId.replace(/[^a-z0-9]+/gi,'')}`;

  useEffect(()=>{
    if(!expanded){setPosition(null);return;}
    const updatePosition=()=>{
      const rect=triggerRef.current?.getBoundingClientRect();
      if(!rect)return;
      const margin=12;
      const desiredMax=Math.min(compact?220:290,Math.floor(window.innerHeight*.44));
      const availableBelow=Math.max(0,window.innerHeight-rect.bottom-margin-8);
      const availableAbove=Math.max(0,rect.top-margin-8);
      const placement:DropdownPosition['placement'] =
        availableBelow<Math.min(desiredMax,150)&&availableAbove>availableBelow?'above':'below';
      const available=placement==='above'?availableAbove:availableBelow;
      const maxHeight=Math.max(90,Math.min(desiredMax,available||desiredMax));
      const width=Math.min(rect.width,window.innerWidth-margin*2);
      const left=Math.max(margin,Math.min(rect.left,window.innerWidth-width-margin));
      const top=placement==='above'
        ? Math.max(margin,rect.top-8-maxHeight)
        : Math.min(window.innerHeight-margin-maxHeight,rect.bottom+8);
      setPosition({top,left,width,maxHeight,placement});
    };
    updatePosition();
    const onOutsidePointer=(event:PointerEvent)=>{
      const target=event.target as Node;
      if(!wrapperRef.current?.contains(target)&&!optionsRef.current?.contains(target)){
        setExpanded(false);
        setQuery('');
      }
    };
    const onKeyDown=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){
        setExpanded(false);
        setQuery('');
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('resize',updatePosition);
    window.addEventListener('scroll',updatePosition,true);
    document.addEventListener('pointerdown',onOutsidePointer);
    document.addEventListener('keydown',onKeyDown);
    return()=>{
      window.removeEventListener('resize',updatePosition);
      window.removeEventListener('scroll',updatePosition,true);
      document.removeEventListener('pointerdown',onOutsidePointer);
      document.removeEventListener('keydown',onKeyDown);
    };
  },[expanded,compact]);

  useEffect(()=>{
    if(!expanded||!position||position.placement!=='above')return;
    const triggerRect=triggerRef.current?.getBoundingClientRect();
    const menuRect=optionsRef.current?.getBoundingClientRect();
    if(!triggerRect||!menuRect)return;
    const measuredTop=Math.max(12,triggerRect.top-8-menuRect.height);
    if(Math.abs(measuredTop-position.top)>1){
      setPosition(current=>current?{...current,top:measuredTop}:current);
    }
  },[expanded,position,filtered.length,searchable]);

  const portalTarget = wrapperRef.current?.closest('.app');
  const menu = expanded&&position&&portalTarget ? createPortal(
    <div
      ref={optionsRef}
      className={`inline-dropdown-options floating-dropdown-options ${position.placement==='above'?'opens-above':'opens-below'}`}
      id={listId}
      role="listbox"
      aria-label={ariaLabel}
      style={{top:position.top,left:position.left,width:position.width,maxHeight:position.maxHeight}}
    >
      {searchable&&<input
        className="inline-dropdown-search"
        type="search"
        value={query}
        onChange={event=>setQuery(event.target.value)}
        placeholder={searchPlaceholder}
        aria-label={searchPlaceholder}
      />}
      {filtered.length>0?filtered.map(option=><button
        key={option.value}
        type="button"
        role="option"
        aria-selected={currentValue===option.value}
        className={`inline-dropdown-option ${currentValue===option.value?'selected':''}`}
        onClick={()=>{if(onChange)onChange(option.value);else setInternalValue(option.value);setExpanded(false);setQuery('');triggerRef.current?.focus();}}
      >
        <span>{option.label}</span>
        {currentValue===option.value&&<Check size={15}/>}
      </button>):<div className="inline-dropdown-empty">{emptyLabel}</div>}
    </div>,
    portalTarget
  ) : null;

  return <>
    <div ref={wrapperRef} className={`inline-dropdown ${compact?'compact':''}`}>
      <button
        ref={triggerRef}
        type="button"
        className={`inline-dropdown-trigger ${expanded?'expanded':''}`}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={expanded}
        aria-controls={expanded?listId:undefined}
        onClick={()=>{setExpanded(open=>!open);setQuery('');}}
      >
        <span>{selected?.label || '—'}</span>
        <ChevronDown size={16} aria-hidden="true"/>
      </button>
      {name&&<input type="hidden" name={name} value={currentValue}/>}
    </div>
    {menu}
  </>;
}

function CompassIcon(){return <Globe2 size={17}/>;}
function SlidersIcon(){return <Settings2 size={17}/>;}

function TelegramBrandIcon({size=17}:{size?:number}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label="Telegram" focusable="false">
    <path fill="currentColor" d="M21.7 4.1 18.6 19c-.23 1.05-.85 1.31-1.72.82l-4.76-3.51-2.3 2.22c-.25.25-.46.46-.94.46l.34-4.85 8.83-7.98c.38-.34-.08-.53-.59-.19L6.54 12.94l-4.63-1.45c-1.01-.32-1.03-1.01.21-1.5L20.2 2.92c.84-.31 1.58.2 1.3 1.18Z"/>
  </svg>;
}
function WhatsAppBrandIcon({size=17}:{size?:number}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label="WhatsApp" focusable="false">
    <path fill="currentColor" d="M20.52 3.48A11.82 11.82 0 0 0 12.1 0C5.56 0 .24 5.31.23 11.85c0 2.09.55 4.13 1.6 5.93L.13 24l6.37-1.67a11.9 11.9 0 0 0 5.6 1.42h.01c6.54 0 11.86-5.32 11.87-11.86a11.8 11.8 0 0 0-3.46-8.41ZM12.1 21.74a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.78.99 1.01-3.69-.24-.38a9.84 9.84 0 0 1-1.51-5.22c0-5.47 4.45-9.92 9.92-9.92a9.86 9.86 0 0 1 7.02 2.91 9.86 9.86 0 0 1 2.9 7.03c0 5.47-4.45 9.92-9.93 9.92Zm5.45-7.43c-.3-.15-1.77-.87-2.04-.97-.28-.1-.48-.15-.68.15-.2.3-.78.97-.96 1.17-.18.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.47-.89-.79-1.49-1.77-1.67-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.53.15-.18.2-.3.3-.5.1-.2.05-.38-.03-.53-.08-.15-.68-1.63-.93-2.23-.24-.58-.49-.5-.68-.51h-.58c-.2 0-.53.08-.81.38-.28.3-1.06 1.03-1.06 2.51s1.09 2.91 1.24 3.11c.15.2 2.14 3.27 5.18 4.59.72.31 1.28.5 1.72.64.72.23 1.37.2 1.89.12.58-.09 1.77-.73 2.02-1.43.25-.71.25-1.31.18-1.43-.08-.13-.28-.2-.58-.35Z"/>
  </svg>;
}

function KeyRoundIcon(){return <LockKeyhole size={18}/>;}


function GaugeIcon(){return <Activity size={16}/>;}
