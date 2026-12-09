import {
  table, integer, text, boolean, json, index, sql
} from 'sdk/db';

// Telegram Serverless uses a per-bot SQLite database.
// This platform currently documents no foreign keys: ownership checks are done in every query.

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
