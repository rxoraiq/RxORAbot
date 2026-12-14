import {
  table, integer, text, boolean, json, index, sql
} from 'sdk/db';

// Telegram Serverless uses one SQLite-backed database per bot.
// The platform DB DSL has no foreign keys: every query must be scoped by Telegram ID.

export const users = table('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  tgId: integer('tg_id').notNull().unique(),
  username: text('username'),
  firstName: text('first_name'),
  language: text('language').notNull().default('en'),
  timezone: text('timezone').notNull().default('UTC'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`)
}, (t) => ({
  tgIdIdx: index('idx_users_tg_id').on(t.tgId)
}));

export const consents = table('consents', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  tgId: integer('tg_id').notNull(),
  consentType: text('consent_type').notNull(),
  policyVersion: text('policy_version').notNull(),
  granted: boolean('granted').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`)
}, (t) => ({
  userConsentIdx: index('idx_consents_user_type').on(t.tgId, t.consentType)
}));

export const prescriptions = table('prescriptions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  tgId: integer('tg_id').notNull(),
  telegramFileId: text('telegram_file_id'),
  telegramFileUniqueId: text('telegram_file_unique_id'),
  status: text('status').notNull().default('received'),
  extractedData: json('extracted_data'),
  expiresAt: integer('expires_at'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`)
}, (t) => ({
  userPrescriptionIdx: index('idx_prescriptions_user_created').on(t.tgId, t.createdAt)
}));

export const reminders = table('reminders', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  tgId: integer('tg_id').notNull(),
  label: text('label').notNull(),
  instruction: text('instruction'),
  dueAt: integer('due_at').notNull(),
  timezone: text('timezone').notNull().default('UTC'),
  status: text('status').notNull().default('pending'),
  sendingAt: integer('sending_at').notNull().default(0),
  sentAt: integer('sent_at'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`)
}, (t) => ({
  dueIdx: index('idx_reminders_due_status').on(t.status, t.dueAt),
  userIdx: index('idx_reminders_user').on(t.tgId)
}));

export const auditEvents = table('audit_events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  tgId: integer('tg_id'),
  eventType: text('event_type').notNull(),
  outcome: text('outcome').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`)
}, (t) => ({
  auditTimeIdx: index('idx_audit_created').on(t.createdAt)
}));

// Subscription plans are disabled and unpriced until the owner configures the model-cost budget.
// payment_transactions.tg_id and subscriptions.tg_id are nullable so account deletion
// can de-link financial evidence while retaining only legally required transaction facts.
export const subscriptionPlans = table('subscription_plans', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  slug: text('slug').notNull().unique(),
  nameEn: text('name_en').notNull(),
  nameAr: text('name_ar').notNull(),
  descriptionEn: text('description_en').notNull().default(''),
  descriptionAr: text('description_ar').notNull().default(''),
  durationUnit: text('duration_unit').notNull().default('month'),
  durationValue: integer('duration_value').notNull().default(1),
  priceStars: integer('price_stars'),
  active: boolean('active').notNull().default(false),
  allowRecurring: boolean('allow_recurring').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`)
}, (t) => ({
  planActiveIdx: index('idx_subscription_plans_active').on(t.active, t.sortOrder)
}));

export const paymentTransactions = table('payment_transactions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  tgId: integer('tg_id'),
  invoicePayload: text('invoice_payload').notNull().unique(),
  planSlug: text('plan_slug').notNull(),
  amountStars: integer('amount_stars').notNull(),
  currency: text('currency').notNull().default('XTR'),
  status: text('status').notNull().default('pending'),
  telegramChargeId: text('telegram_charge_id').unique(),
  providerChargeId: text('provider_charge_id'),
  recurring: boolean('recurring').notNull().default(false),
  subscriptionPeriod: integer('subscription_period'),
  expiresAt: integer('expires_at'),
  entitlementApplied: boolean('entitlement_applied').notNull().default(false),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`)
}, (t) => ({
  paymentUserIdx: index('idx_payment_transactions_user').on(t.tgId, t.createdAt),
  paymentStatusIdx: index('idx_payment_transactions_status').on(t.status)
}));

export const subscriptions = table('subscriptions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  tgId: integer('tg_id'),
  planSlug: text('plan_slug').notNull(),
  status: text('status').notNull().default('active'),
  source: text('source').notNull(),
  paymentTransactionId: integer('payment_transaction_id').unique(),
  activationCodeId: integer('activation_code_id').unique(),
  telegramChargeId: text('telegram_charge_id').unique(),
  startsAt: integer('starts_at').notNull(),
  endsAt: integer('ends_at').notNull(),
  autoRenew: boolean('auto_renew').notNull().default(false),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`)
}, (t) => ({
  subscriptionUserIdx: index('idx_subscriptions_user_status').on(t.tgId, t.status, t.endsAt),
  subscriptionExpiryIdx: index('idx_subscriptions_expiry').on(t.status, t.endsAt)
}));

export const activationCodes = table('activation_codes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  codeHash: text('code_hash').notNull().unique(),
  planSlug: text('plan_slug').notNull(),
  boundTelegramId: integer('bound_telegram_id').notNull(),
  issuedBy: integer('issued_by').notNull(),
  purpose: text('purpose').notNull(),
  note: text('note'),
  status: text('status').notNull().default('issued'),
  expiresAt: integer('expires_at').notNull(),
  redeemedBy: integer('redeemed_by'),
  redeemedAt: integer('redeemed_at'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`)
}, (t) => ({
  codeUserIdx: index('idx_activation_codes_user').on(t.boundTelegramId, t.status),
  codeExpiryIdx: index('idx_activation_codes_expiry').on(t.status, t.expiresAt)
}));

export const premiumEmojiAssets = table('premium_emoji_assets', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  customEmojiId: text('custom_emoji_id').notNull().unique(),
  fallbackEmoji: text('fallback_emoji').notNull(),
  label: text('label').notNull().default('general'),
  stickerSetName: text('sticker_set_name'),
  fileId: text('file_id'),
  fileUniqueId: text('file_unique_id'),
  active: boolean('active').notNull().default(true),
  submittedBy: integer('submitted_by').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`)
}, (t) => ({
  emojiActiveIdx: index('idx_premium_emoji_active').on(t.active, t.label)
}));
