import { sql } from 'drizzle-orm'
import {
  pgTable, pgEnum, uuid, text, timestamp, integer, jsonb, index, uniqueIndex, check,
} from 'drizzle-orm/pg-core'

const id = () => uuid('id').primaryKey().defaultRandom()
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
const orgId = () => uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' })
const clientId = () => uuid('client_id').notNull().references(() => clients.id, { onDelete: 'cascade' })

export const userRole = pgEnum('user_role', ['agency_owner', 'agency_member', 'client_admin', 'client_member'])
export const clientStatus = pgEnum('client_status', ['active', 'paused', 'archived'])
export const campaignStatus = pgEnum('campaign_status', ['draft', 'active', 'paused', 'archived'])
export const leadStatus = pgEnum('lead_status', [
  'new', 'contacted', 'qualified', 'appointment_booked', 'appointment_completed', 'proposal_sent', 'won', 'lost',
])
export const qualificationStatus = pgEnum('qualification_status', [
  'pending', 'qualified', 'potentially_qualified', 'not_qualified',
])

export const organizations = pgTable('organizations', {
  id: id(),
  name: text('name').notNull(),
  createdAt: createdAt(),
})

export const clients = pgTable('clients', {
  id: id(),
  organizationId: orgId(),
  name: text('name').notNull(),
  industry: text('industry').notNull(),
  timezone: text('timezone').notNull().default('America/Chicago'),
  phone: text('phone'),
  website: text('website'),
  notificationEmails: text('notification_emails').array().notNull().default(sql`'{}'::text[]`),
  status: clientStatus('status').notNull().default('active'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index('clients_org_idx').on(t.organizationId)])

export const users = pgTable('users', {
  id: id(),
  organizationId: orgId(),
  // Null for agency roles; required for client roles (enforced by check constraint).
  clientId: uuid('client_id').references(() => clients.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  name: text('name').notNull(),
  role: userRole('role').notNull(),
  passwordHash: text('password_hash'),
  inviteTokenHash: text('invite_token_hash'),
  inviteExpiresAt: timestamp('invite_expires_at', { withTimezone: true }),
  disabledAt: timestamp('disabled_at', { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex('users_email_uq').on(sql`lower(${t.email})`),
  index('users_org_idx').on(t.organizationId),
  index('users_client_idx').on(t.clientId),
  uniqueIndex('users_invite_uq').on(t.inviteTokenHash),
  check('users_client_role_ck', sql`(${t.role} in ('client_admin','client_member')) = (${t.clientId} is not null)`),
])

export type FormField = {
  name: string
  label: string
  type: 'text' | 'email' | 'tel' | 'zip' | 'textarea' | 'select'
  required: boolean
  options?: string[]
}

export const campaigns = pgTable('campaigns', {
  id: id(),
  organizationId: orgId(),
  clientId: clientId(),
  name: text('name').notNull(),
  industry: text('industry').notNull(),
  service: text('service'),
  location: text('location'),
  leadSource: text('lead_source').notNull().default('website'),
  status: campaignStatus('status').notNull().default('draft'),
  // Unguessable key used by public forms; never derived from internal IDs.
  publicKey: text('public_key').notNull(),
  formFields: jsonb('form_fields').$type<FormField[]>().notNull(),
  avgJobValueCents: integer('avg_job_value_cents'),
  notifyEmails: text('notify_emails').array().notNull().default(sql`'{}'::text[]`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  uniqueIndex('campaigns_public_key_uq').on(t.publicKey),
  index('campaigns_org_client_idx').on(t.organizationId, t.clientId),
  index('campaigns_status_idx').on(t.status),
])

export const leads = pgTable('leads', {
  id: id(),
  organizationId: orgId(),
  clientId: clientId(),
  campaignId: uuid('campaign_id').references(() => campaigns.id, { onDelete: 'set null' }),
  name: text('name').notNull(),
  phone: text('phone'),
  email: text('email'),
  address: text('address'),
  zip: text('zip'),
  serviceRequested: text('service_requested'),
  message: text('message'),
  source: text('source').notNull(),
  status: leadStatus('status').notNull().default('new'),
  qualificationStatus: qualificationStatus('qualification_status').notNull().default('pending'),
  estimatedValueCents: integer('estimated_value_cents'),
  assignedUserId: uuid('assigned_user_id').references(() => users.id, { onDelete: 'set null' }),
  lastContactAt: timestamp('last_contact_at', { withTimezone: true }),
  nextFollowUpAt: timestamp('next_follow_up_at', { withTimezone: true }),
  optedOutAt: timestamp('opted_out_at', { withTimezone: true }),
  consentText: text('consent_text'),
  // Extra configurable form answers, exactly as submitted by the visitor.
  fields: jsonb('fields').$type<Record<string, string>>().notNull().default({}),
  // Attribution
  utmSource: text('utm_source'),
  utmMedium: text('utm_medium'),
  utmCampaign: text('utm_campaign'),
  utmContent: text('utm_content'),
  utmTerm: text('utm_term'),
  gclid: text('gclid'),
  landingPageUrl: text('landing_page_url'),
  referrer: text('referrer'),
  ipHash: text('ip_hash'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index('leads_org_client_created_idx').on(t.organizationId, t.clientId, t.createdAt),
  index('leads_campaign_idx').on(t.campaignId),
  index('leads_status_idx').on(t.clientId, t.status),
  index('leads_source_idx').on(t.clientId, t.source),
  index('leads_created_idx').on(t.createdAt),
])

// Timeline + communication history for a lead (notes, status changes, notifications, messages).
export const leadEvents = pgTable('lead_events', {
  id: id(),
  organizationId: orgId(),
  clientId: clientId(),
  leadId: uuid('lead_id').notNull().references(() => leads.id, { onDelete: 'cascade' }),
  type: text('type').notNull(),
  actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
  body: text('body'),
  data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
}, (t) => [index('lead_events_lead_idx').on(t.leadId, t.createdAt)])

export const auditLogs = pgTable('audit_logs', {
  id: id(),
  organizationId: orgId(),
  actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  entity: text('entity').notNull(),
  entityId: uuid('entity_id'),
  data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
}, (t) => [index('audit_logs_org_created_idx').on(t.organizationId, t.createdAt)])

export const rateLimits = pgTable('rate_limits', {
  key: text('key').primaryKey(),
  windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
  count: integer('count').notNull(),
})

export type Lead = typeof leads.$inferSelect
export type Campaign = typeof campaigns.$inferSelect
export type Client = typeof clients.$inferSelect
export type User = typeof users.$inferSelect
export type LeadStatus = (typeof leadStatus.enumValues)[number]
export type UserRole = (typeof userRole.enumValues)[number]
