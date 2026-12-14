
import { api, db } from 'sdk';
import { and, desc, eq } from 'sdk/db';
import { getOrCreateUser } from '../lib/users.js';
import { getLanguage, t } from '../lib/i18n.js';
import { isOwner, publicBotConfig } from '../lib/roles.js';
import {
  users, subscriptions, paymentTransactions, activationCodes, subscriptionPlans,
  auditEvents
} from '../schema.js';
import { capturePremiumEmojis, getPremiumEmojiId, customEmojiHtml } from '../lib/premium-emoji.js';
import { addPlanDuration } from '../lib/subscriptions.js';
import { getCommand, hasMeaningfulText } from '../lib/message-utils.js';

async function sendToMessage(message, params) {
  const threadId = message.message_thread_id;
  return api.sendMessage({
    chat_id: message.chat.id,
    ...(threadId ? { message_thread_id: threadId } : {}),
    ...params
  });
}

async function mainKeyboard(lang, isPrivate) {
  const ar = lang === 'ar';
  const config = publicBotConfig();
  const labels = ['app','scan','drug','premium','reminder','privacy','support','general'];
  const emojiRows = await Promise.all(labels.map((label)=>getPremiumEmojiId(label)));
  const emoji = Object.fromEntries(labels.map((label,index)=>[label,emojiRows[index]]));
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

async function applyPaidSubscription(message) {
  const payment = message.successful_payment;
  const tgId = Number(message.from?.id);
  if (!payment || !tgId) return { ok: false };

  const chargeId = String(payment.telegram_payment_charge_id || '');
  const payload = String(payment.invoice_payload || '');
  if (!chargeId || !payload || payment.currency !== 'XTR') return { ok: false };

  // A repeated Telegram update is harmless once its entitlement was applied.
  let transaction = await db.select().from(paymentTransactions)
    .where(eq(paymentTransactions.telegramChargeId, chargeId)).get();
  if (transaction?.entitlementApplied) return { ok: true, duplicate: true };

  // First charge references the pending invoice payload. Renewal charges reuse
  // that payload, so each renewal receives its own charge-id keyed ledger row.
  let original = await db.select().from(paymentTransactions)
    .where(eq(paymentTransactions.invoicePayload, payload)).get();
  if (!original || Number(original.tgId) !== tgId ||
      Number(payment.total_amount) !== Number(original.amountStars)) {
    return { ok: false };
  }

  const now = Math.floor(Date.now() / 1000);
  const isRenewal = original.status !== 'pending';
  if (isRenewal && !(original.recurring && payment.is_recurring)) return { ok: false };

  if (isRenewal) {
    const baseSubscription = await db.select().from(subscriptions)
      .where(and(
        eq(subscriptions.tgId, tgId),
        eq(subscriptions.paymentTransactionId, original.id),
        eq(subscriptions.source, 'telegram_stars')
      )).get();
    if (!baseSubscription) return { ok: false };

    if (!transaction) {
      const renewalPayload = `renewal_${chargeId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 100)}`;
      try {
        await db.insert(paymentTransactions).values({
          tgId,
          invoicePayload: renewalPayload,
          planSlug: original.planSlug,
          amountStars: Number(payment.total_amount),
          currency: payment.currency,
          status: 'pending',
          telegramChargeId: chargeId,
          providerChargeId: payment.provider_payment_charge_id || null,
          recurring: true,
          subscriptionPeriod: 2592000,
          entitlementApplied: false
        }).run();
      } catch (error) {
        // If another delivery inserted the unique charge id, resume that row.
        transaction = await db.select().from(paymentTransactions)
          .where(eq(paymentTransactions.telegramChargeId, chargeId)).get();
        if (!transaction) throw error;
      }
      if (!transaction) {
        transaction = await db.select().from(paymentTransactions)
          .where(eq(paymentTransactions.telegramChargeId, chargeId)).get();
      }
    }

    if (!transaction || Number(transaction.tgId) !== tgId ||
        Number(transaction.amountStars) !== Number(payment.total_amount)) return { ok: false };

    const newExpiry = payment.subscription_expiration_date
      ? Number(payment.subscription_expiration_date)
      : Math.max(Number(baseSubscription.endsAt), now) + 2592000;
    if (!Number.isFinite(newExpiry) || newExpiry <= now) return { ok: false };

    const renewalEntitlement = await db.select().from(subscriptions)
      .where(eq(subscriptions.paymentTransactionId, transaction.id)).get();
    if (!renewalEntitlement) {
      const periodStart = Math.max(Number(baseSubscription.endsAt), newExpiry - 2592000);
      try {
        await db.insert(subscriptions).values({
          tgId,
          planSlug: original.planSlug,
          status: 'active',
          source: 'telegram_stars',
          paymentTransactionId: transaction.id,
          telegramChargeId: chargeId,
          startsAt: periodStart,
          endsAt: newExpiry,
          autoRenew: false
        }).run();
      } catch (error) {
        const raced = await db.select().from(subscriptions)
          .where(eq(subscriptions.paymentTransactionId, transaction.id)).get();
        if (!raced) throw error;
      }
    }

    // Keep the original subscription row as the renewal-control record and
    // preserve its original paid-through end date. Each renewal is a separate
    // entitlement row; this makes cancellation independent of the current
    // entitlement end and allows a refunded renewal to be removed cleanly.
    await db.update(subscriptions).set({
      status: 'active',
      autoRenew: true,
      updatedAt: now
    }).where(eq(subscriptions.id, baseSubscription.id)).run();

    await db.update(paymentTransactions).set({
      status: 'paid',
      providerChargeId: payment.provider_payment_charge_id || null,
      entitlementApplied: true,
      updatedAt: now
    }).where(eq(paymentTransactions.id, transaction.id)).run();

    await db.insert(auditEvents).values({
      tgId, eventType: 'stars_subscription_renewal', outcome: 'verified'
    }).run();
    return { ok: true, renewed: true };
  }

  if (original.status !== 'pending' ||
      (original.expiresAt && Number(original.expiresAt) < now)) return { ok: false };

  // Resume safely if Telegram redelivers after the subscription row was written.
  const existing = await db.select().from(subscriptions)
    .where(eq(subscriptions.paymentTransactionId, original.id)).get();

  if (!existing) {
    const plan = await db.select().from(subscriptionPlans)
      .where(eq(subscriptionPlans.slug, original.planSlug)).get();
    if (!plan || !Number.isInteger(plan.durationValue) || plan.durationValue < 1) return { ok: false };

    const current = await db.select().from(subscriptions)
      .where(and(eq(subscriptions.tgId, tgId), eq(subscriptions.status, 'active')))
      .orderBy(desc(subscriptions.endsAt))
      .limit(1)
      .get();
    const startsAt = Math.max(now, Number(current?.endsAt || now));
    const endsAt = payment.subscription_expiration_date
      ? Number(payment.subscription_expiration_date)
      : addPlanDuration(startsAt, plan.durationUnit, plan.durationValue);
    if (!Number.isFinite(endsAt) || endsAt <= startsAt) return { ok: false };

    try {
      await db.insert(subscriptions).values({
        tgId,
        planSlug: original.planSlug,
        status: 'active',
        source: 'telegram_stars',
        paymentTransactionId: original.id,
        telegramChargeId: chargeId,
        startsAt,
        endsAt,
        autoRenew: Boolean(original.recurring && payment.is_recurring)
      }).run();
    } catch (error) {
      const raced = await db.select().from(subscriptions)
        .where(eq(subscriptions.paymentTransactionId, original.id)).get();
      if (!raced) throw error;
    }
  }

  await db.update(paymentTransactions).set({
    status: 'paid',
    telegramChargeId: chargeId,
    providerChargeId: payment.provider_payment_charge_id || null,
    entitlementApplied: true,
    updatedAt: now
  }).where(eq(paymentTransactions.id, original.id)).run();

  await db.insert(auditEvents).values({
    tgId, eventType: 'stars_payment_success', outcome: 'verified'
  }).run();
  return { ok: true };
}

export default async function (message) {
  if (!message?.chat?.id || !message?.from) return;

  const user = await getOrCreateUser(message.from);
  const lang = user?.language === 'ar' ? 'ar' : getLanguage(message.from);
  const isPrivate = message.chat.type === 'private';

  if (message.successful_payment) {
    const result = await applyPaidSubscription(message);
    // Telegram may redeliver the same successful-payment update. The ledger
    // returns duplicate=true once the entitlement is already applied; avoid
    // sending a second confirmation for that replay.
    if (result.duplicate) return;
    await sendToMessage(message, {
      text: result.ok
        ? (lang === 'ar'
          ? 'تم تأكيد دفعة Telegram Stars وتحديث اشتراكك.'
          : 'Your Telegram Stars payment was confirmed and your subscription was updated.')
        : (lang === 'ar'
          ? 'وصل إشعار الدفع لكن لم نتمكن من مطابقة المعاملة. تواصل مع الدعم ولا تعاود الدفع.'
          : 'Payment arrived but could not be matched. Contact support and do not pay again.')
    });
    return;
  }

  const commandText = String(message.text || '').trim();
  const command = getCommand(commandText);
  const customEmojiEntities = [
    ...(Array.isArray(message.entities) ? message.entities : []),
    ...(Array.isArray(message.caption_entities) ? message.caption_entities : [])
  ];
  const containsCustomEmoji = customEmojiEntities.some((entity) => entity.type === 'custom_emoji');

  if (command === '/emoji_add' && isPrivate && isOwner(message.from.id)) {
    try {
      const count = await capturePremiumEmojis(message, message.from.id);
      await sendToMessage(message, {
        text: count
          ? (lang === 'ar' ? `تم حفظ ${count} من إيموجيات Premium.` : `Premium emoji inbox: saved ${count} custom emoji asset(s).`)
          : (lang === 'ar'
            ? 'ردّي على رسالة تحتوي إيموجي Premium ثم أرسلي /emoji_add. يمكنك إضافة تصنيف مثل #scan أو #premium إلى الأمر.'
            : 'Reply to a message containing one or more Premium custom emojis, then send /emoji_add. Add a category tag such as #scan or #premium to the command.')
      });
    } catch (error) {
      console.error('Premium emoji command failed', { type: error?.name || 'Error' });
      await sendToMessage(message, { text: lang === 'ar' ? 'تعذر حفظ إيموجي Premium. حاولي مرة أخرى.' : 'The Premium emoji could not be saved. Please retry.' });
    }
    return;
  }

  if (isPrivate && isOwner(message.from.id) && containsCustomEmoji) {
    try {
      const count = await capturePremiumEmojis(message, message.from.id);
      await sendToMessage(message, {
        text: count
          ? `Premium emoji inbox: saved ${count} custom emoji asset(s).`
          : 'No custom emoji identifiers were found in this message. Try forwarding the emoji or use /emoji_add as a reply.'
      });
    } catch (error) {
      console.error('Premium emoji capture failed', { type: error?.name || 'Error' });
      await sendToMessage(message, {
        text: lang === 'ar' ? 'تعذر حفظ الإيموجي حالياً. حاولي مرة أخرى أو استخدمي /emoji_add رداً على الرسالة.' : 'The custom emoji could not be saved. Try again or reply to the message with /emoji_add.'
      });
    }
    return;
  }

  if (message.photo || message.document) {
    await sendToMessage(message, {
      text: lang === 'ar'
        ? 'استلام الوصفات غير مفعّل بعد. لا ترسل معلومات طبية حقيقية حتى تكتمل بوابة الرفع الآمن.'
        : 'Prescription intake is not enabled yet. Do not send real health documents until the secure upload workflow is released.'
    });
    return;
  }

  if (command === '/start' || command === '/menu') {
    const config = publicBotConfig();
    const [generalEmoji] = await Promise.all([getPremiumEmojiId('general')]);
    const mark = customEmojiHtml(generalEmoji, config.botOwnerHasPremium) || '✦';
    const heading = command === '/start'
      ? `${mark} <b>RxORA AI</b>\n\n${t(lang, 'welcome')}\n\n${t(lang, 'disclaimer')}\n\n${t(lang, 'menu')}`
      : `${mark} <b>RxORA AI</b>\n\n${t(lang, 'menu')}`;
    await sendToMessage(message, {
      text: heading,
      parse_mode: 'HTML',
      reply_markup: await mainKeyboard(lang, isPrivate),
      link_preview_options: { is_disabled: true }
    });
    return;
  }

  if (command === '/app') {
    const config = publicBotConfig();
    if (!isPrivate || !config.miniAppUrl) {
      await sendToMessage(message, { text: t(lang, 'openApp') });
      return;
    }
    await sendToMessage(message, {
      text: t(lang, 'openApp'),
      reply_markup: { inline_keyboard: [[{
        text: lang === 'ar' ? 'فتح RxORA' : 'Open RxORA',
        web_app: { url: config.miniAppUrl },
        style: 'success'
      }]] }
    });
    return;
  }

  if (command === '/id') {
    await sendToMessage(message, {
      text: isPrivate
        ? `Your Telegram ID: ${message.from.id}`
        : (lang === 'ar' ? 'استخدم هذا الأمر في المحادثة الخاصة حفاظاً على الخصوصية.' : 'Use this command in the private chat for privacy.')
    });
    return;
  }

  if (command === '/admin') {
    if (!isPrivate || !isOwner(message.from.id)) {
      await sendToMessage(message, { text: lang === 'ar' ? 'هذا الأمر للمالك فقط.' : 'This command is restricted to the bot owner.' });
      return;
    }
    const now = Math.floor(Date.now() / 1000);
    const [userCount, activeSubs, paidCount, codeCount] = await Promise.all([
      db.$count(users),
      db.$count(subscriptions, eq(subscriptions.status, 'active')),
      db.$count(paymentTransactions, eq(paymentTransactions.status, 'paid')),
      db.$count(activationCodes, eq(activationCodes.status, 'issued'))
    ]);
    const config = publicBotConfig();
    await sendToMessage(message, {
      text: lang === 'ar' ? [
        'لوحة مالك RxORA',
        `المستخدمون: ${userCount}`,
        `سجلات الاشتراكات النشطة: ${activeSubs}`,
        `معاملات Stars المدفوعة: ${paidCount}`,
        `أكواد التفعيل الصادرة: ${codeCount}`,
        '',
        'افتح التطبيق المصغر ← الحساب ← لوحة المالك للإدارة التفصيلية.'
      ].join('\n') : [
        'RxORA OWNER CONSOLE',
        `Users: ${userCount}`,
        `Active subscription records: ${activeSubs}`,
        `Paid Stars transactions: ${paidCount}`,
        `Issued activation codes: ${codeCount}`,
        '',
        'Open the Mini App → Profile → Owner console for detailed management.'
      ].join('\n'),
      reply_markup: config.miniAppUrl ? {
        inline_keyboard: [[{ text: lang === 'ar' ? 'فتح لوحة المالك' : 'Open owner console', web_app: { url: config.miniAppUrl }, style: 'success' }]]
      } : undefined
    });
    await db.insert(auditEvents).values({ tgId: message.from.id, eventType: 'owner_admin_opened', outcome: 'allowed' }).run();
    return;
  }

  if (command === '/plans') {
    const config = publicBotConfig();
    await sendToMessage(message, {
      text: lang === 'ar'
        ? 'خطط RxORA Premium والأسعار ستظهر داخل التطبيق عند اعتمادها. الدفع للخدمات الرقمية داخل Telegram يكون عبر Stars.'
        : 'RxORA Premium plans and prices will appear in the Mini App once configured. Digital services inside Telegram are paid using Stars.',
      reply_markup: config.miniAppUrl ? {
        inline_keyboard: [[{ text: lang === 'ar' ? 'عرض الخطط' : 'View plans', web_app: { url: config.miniAppUrl }, style: 'success' }]]
      } : undefined
    });
    return;
  }

  if (command === '/privacy' || command === '/terms' || command === '/help') {
    const config = publicBotConfig();
    const base = config.miniAppUrl || '';
    const documentPath = command === '/privacy' ? 'privacy' : 'terms';
    const documentUrl = base ? `${base}legal/${documentPath}-${lang}.html` : '';
    const body = command === '/privacy'
      ? `${t(lang, 'privacy')}${documentUrl ? `\n\n${documentUrl}` : ''}`
      : command === '/terms'
        ? `${lang === 'ar' ? 'شروط الاستخدام متاحة داخل تطبيق RxORA.' : 'Terms of Service are available inside the RxORA Mini App.'}${documentUrl ? `\n\n${documentUrl}` : ''}`
        : `${t(lang, 'help')}\n/plans — Premium plans\n/activate — redeem a code\n/paysupport — payment support`;
    await sendToMessage(message, { text: body, link_preview_options: { is_disabled: true } });
    return;
  }

  if (command === '/support' || command === '/paysupport') {
    const config = publicBotConfig();
    await sendToMessage(message, {
      text: command === '/paysupport' ? t(lang, 'paymentSupport') :
        (lang === 'ar' ? 'للتواصل مع فريق دعم RxORA:' : 'Contact RxORA support:'),
      reply_markup: config.supportUrl ? {
        inline_keyboard: [[{ text: '@' + config.supportUsername, url: config.supportUrl, style: 'primary' }]]
      } : undefined
    });
    return;
  }

  if (command === '/activate') {
    await sendToMessage(message, {
      text: lang === 'ar'
        ? 'افتح Mini App ← Premium ← تفعيل كود. الأكواد مخصصة لحساب Telegram واحد وتُستخدم مرة واحدة.'
        : 'Open Mini App → Premium → Redeem code. Activation codes are account-bound and single-use.'
    });
    return;
  }

  // Non-text updates (stickers, emoji-only messages, voice notes, etc.) do
  // not need a generic error response. Users can request the menu explicitly.
  if (!hasMeaningfulText(commandText) || !isPrivate) return;

  await sendToMessage(message, { text: `${t(lang, 'unknown')}\n/menu` });
}
