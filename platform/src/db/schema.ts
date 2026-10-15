import { sql } from 'drizzle-orm'
import {
  pgTable, pgEnum, uuid, text, timestamp, integer, jsonb, index, uniqueIndex, check, boolean, date,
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

export type QualificationRule = 'must_be_provided' | 'must_be_one_of' | 'disqualify_if_one_of'
export type QualificationCriterion = { id: string; label: string; field: string; rule: QualificationRule; values: string[] }
export type QualificationConfig = {
  criteria: QualificationCriterion[]
  ai: { enabled: boolean; instructions: string }
}
export type FollowUpStep = { delayMinutes: number; channel: 'sms' | 'email'; subject?: string; body: string }
export type FollowUpConfig = { enabled: boolean; stopOnReply: boolean; skipNotQualified: boolean; steps: FollowUpStep[] }

/** Stored on the lead. `source` says where each fact came from — the AI never writes 'customer' or 'team'. */
export type QualificationResult = {
  status: 'qualified' | 'potentially_qualified' | 'not_qualified'
  decidedBy: 'rules' | 'ai' | 'none'
  criteria: { id: string; label: string; outcome: 'pass' | 'fail' | 'unknown'; value: string | null; source: 'customer' | 'team' | null }[]
  ai?: {
    model: string
    summary: string
    inferred: { label: string; value: string; basis: string }[]
    recommendation: 'qualified' | 'potentially_qualified' | 'not_qualified'
    reason: string
  } | { error: string }
  evaluatedAt: string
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
  qualification: jsonb('qualification').$type<QualificationConfig>().notNull()
    .default({ criteria: [], ai: { enabled: false, instructions: '' } }),
  followUp: jsonb('follow_up').$type<FollowUpConfig>().notNull()
    .default({ enabled: false, stopOnReply: true, skipNotQualified: true, steps: [] }),
  // Which appointment type leads from this campaign book. Null → the client's first active type.
  appointmentTypeId: uuid('appointment_type_id'),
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
  // Normalised +1XXXXXXXXXX for SMS sending and inbound matching.
  phoneE164: text('phone_e164'),
  email: text('email'),
  address: text('address'),
  zip: text('zip'),
  serviceRequested: text('service_requested'),
  message: text('message'),
  source: text('source').notNull(),
  status: leadStatus('status').notNull().default('new'),
  qualificationStatus: qualificationStatus('qualification_status').notNull().default('pending'),
  estimatedValueCents: integer('estimated_value_cents'),
  // Actual job value once won (reports prefer this over the estimate).
  revenueCents: integer('revenue_cents'),
  assignedUserId: uuid('assigned_user_id').references(() => users.id, { onDelete: 'set null' }),
  lastContactAt: timestamp('last_contact_at', { withTimezone: true }),
  nextFollowUpAt: timestamp('next_follow_up_at', { withTimezone: true }),
  optedOutAt: timestamp('opted_out_at', { withTimezone: true }),
  followUpPausedAt: timestamp('follow_up_paused_at', { withTimezone: true }),
  qualification: jsonb('qualification').$type<QualificationResult>(),
  // 'customer' = submitted through a form; 'team' = entered by staff.
  origin: text('origin').notNull().default('customer'),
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
  index('leads_phone_e164_idx').on(t.phoneE164),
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

export const messageDirection = pgEnum('message_direction', ['outbound', 'inbound'])
export const messageChannel = pgEnum('message_channel', ['sms', 'email'])

// One conversation per lead: every SMS/email in or out.
export const messages = pgTable('messages', {
  id: id(),
  organizationId: orgId(),
  clientId: clientId(),
  leadId: uuid('lead_id').notNull().references(() => leads.id, { onDelete: 'cascade' }),
  direction: messageDirection('direction').notNull(),
  channel: messageChannel('channel').notNull(),
  toAddress: text('to_address').notNull(),
  fromAddress: text('from_address'),
  subject: text('subject'),
  body: text('body').notNull(),
  status: text('status').notNull(), // sent | failed | received | logged
  provider: text('provider').notNull(),
  providerId: text('provider_id'),
  error: text('error'),
  sentByUserId: uuid('sent_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  jobId: uuid('job_id'),
  createdAt: createdAt(),
}, (t) => [index('messages_lead_idx').on(t.leadId, t.createdAt)])

export const jobStatus = pgEnum('job_status', ['pending', 'running', 'done', 'skipped', 'failed', 'cancelled'])

// Durable work queue (follow-up steps today; reminders later). Claimed with FOR UPDATE SKIP LOCKED.
export const scheduledJobs = pgTable('scheduled_jobs', {
  id: id(),
  organizationId: orgId(),
  clientId: clientId(),
  leadId: uuid('lead_id').notNull().references(() => leads.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(), // follow_up | reminder
  step: integer('step').notNull().default(0),
  appointmentId: uuid('appointment_id'),
  runAt: timestamp('run_at', { withTimezone: true }).notNull(),
  status: jobStatus('status').notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  lockedAt: timestamp('locked_at', { withTimezone: true }),
  result: text('result'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index('jobs_due_idx').on(t.status, t.runAt),
  index('jobs_lead_idx').on(t.leadId),
])

// Carrier-level SMS opt-outs (STOP) apply to every client sending from our numbers.
export const smsOptOuts = pgTable('sms_opt_outs', {
  phoneE164: text('phone_e164').primaryKey(),
  createdAt: createdAt(),
})

// ----- Booking -----

/** Weekly opening hours in the client's time zone. Keys 0-6 = Sunday-Saturday; times "HH:MM". */
export type WeeklySchedule = Record<'0' | '1' | '2' | '3' | '4' | '5' | '6', { start: string; end: string }[]>

export const staff = pgTable('staff', {
  id: id(),
  organizationId: orgId(),
  clientId: clientId(),
  name: text('name').notNull(),
  email: text('email'),
  phone: text('phone'),
  active: boolean('active').notNull().default(true),
  createdAt: createdAt(),
}, (t) => [index('staff_client_idx').on(t.clientId)])

export const locationType = pgEnum('location_type', ['customer_address', 'business_address', 'phone', 'video'])

export const appointmentTypes = pgTable('appointment_types', {
  id: id(),
  organizationId: orgId(),
  clientId: clientId(),
  name: text('name').notNull(),
  description: text('description'),
  durationMinutes: integer('duration_minutes').notNull().default(60),
  bufferMinutes: integer('buffer_minutes').notNull().default(30),
  slotIntervalMinutes: integer('slot_interval_minutes').notNull().default(30),
  minNoticeHours: integer('min_notice_hours').notNull().default(2),
  maxDaysAhead: integer('max_days_ahead').notNull().default(14),
  locationType: locationType('location_type').notNull().default('customer_address'),
  locationDetail: text('location_detail'),
  schedule: jsonb('schedule').$type<WeeklySchedule>().notNull(),
  // Staff who can take this appointment. Empty = all active staff (or one shared calendar if there are none).
  staffIds: uuid('staff_ids').array().notNull().default(sql`'{}'::uuid[]`),
  active: boolean('active').notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index('appointment_types_client_idx').on(t.clientId)])

export const appointmentStatus = pgEnum('appointment_status', ['scheduled', 'confirmed', 'rescheduled', 'completed', 'no_show', 'cancelled'])

export const appointments = pgTable('appointments', {
  id: id(),
  organizationId: orgId(),
  clientId: clientId(),
  leadId: uuid('lead_id').notNull().references(() => leads.id, { onDelete: 'cascade' }),
  appointmentTypeId: uuid('appointment_type_id').references(() => appointmentTypes.id, { onDelete: 'set null' }),
  staffId: uuid('staff_id').references(() => staff.id, { onDelete: 'set null' }),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
  status: appointmentStatus('status').notNull().default('scheduled'),
  serviceName: text('service_name').notNull(),
  location: text('location'),
  notes: text('notes'),
  bookedBy: text('booked_by').notNull(), // lead | team
  rescheduledToId: uuid('rescheduled_to_id'),
  cancelReason: text('cancel_reason'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index('appointments_client_start_idx').on(t.clientId, t.startsAt),
  index('appointments_staff_start_idx').on(t.staffId, t.startsAt),
  index('appointments_lead_idx').on(t.leadId),
])

// ----- Reporting -----

// Anonymous funnel events from hosted forms / embeds. No IP or personal data — just a random visitor id.
export const trackingEvents = pgTable('tracking_events', {
  id: id(),
  organizationId: orgId(),
  clientId: clientId(),
  campaignId: uuid('campaign_id').notNull().references(() => campaigns.id, { onDelete: 'cascade' }),
  type: text('type').notNull(), // visit | form_start
  visitorId: text('visitor_id').notNull(),
  utmSource: text('utm_source'),
  utmMedium: text('utm_medium'),
  utmCampaign: text('utm_campaign'),
  createdAt: createdAt(),
}, (t) => [
  index('tracking_campaign_idx').on(t.campaignId, t.type, t.createdAt),
  index('tracking_client_idx').on(t.clientId, t.createdAt),
])

// Ad spend / campaign cost, entered per period. Prorated by day when a report covers part of a period.
export const campaignSpend = pgTable('campaign_spend', {
  id: id(),
  organizationId: orgId(),
  clientId: clientId(),
  campaignId: uuid('campaign_id').notNull().references(() => campaigns.id, { onDelete: 'cascade' }),
  periodStart: date('period_start', { mode: 'string' }).notNull(),
  periodEnd: date('period_end', { mode: 'string' }).notNull(),
  amountCents: integer('amount_cents').notNull(),
  source: text('source'), // e.g. "google" to match lead source; null = whole campaign
  note: text('note'),
  createdByUserId: uuid('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, (t) => [
  index('spend_campaign_idx').on(t.campaignId, t.periodStart),
  index('spend_client_idx').on(t.clientId, t.periodStart),
  check('spend_period_ck', sql`${t.periodEnd} >= ${t.periodStart}`),
])

// One monthly report email per client per month.
export const reportSends = pgTable('report_sends', {
  id: id(),
  organizationId: orgId(),
  clientId: clientId(),
  month: text('month').notNull(), // YYYY-MM
  recipients: text('recipients').array().notNull(),
  sentAt: createdAt(),
}, (t) => [uniqueIndex('report_sends_client_month_uq').on(t.clientId, t.month)])

// ----- Packages & subscriptions -----

export const FEATURES = ['qualification', 'followUp', 'booking', 'crm', 'callTracking', 'landingPages', 'advancedReporting'] as const
export type Feature = (typeof FEATURES)[number]
export type FeatureSet = Record<Feature, boolean>

export const packages = pgTable('packages', {
  id: id(),
  organizationId: orgId(),
  name: text('name').notNull(),
  description: text('description'),
  // Prices are set by the agency; null until decided.
  priceCents: integer('price_cents'),
  setupFeeCents: integer('setup_fee_cents'),
  billingInterval: text('billing_interval').notNull().default('month'), // month | year | one_time
  features: jsonb('features').$type<FeatureSet>().notNull(),
  active: boolean('active').notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index('packages_org_idx').on(t.organizationId)])

export const subscriptionStatus = pgEnum('subscription_status', ['trialing', 'active', 'past_due', 'canceled'])

export const subscriptions = pgTable('subscriptions', {
  id: id(),
  organizationId: orgId(),
  clientId: clientId(),
  packageId: uuid('package_id').notNull().references(() => packages.id, { onDelete: 'restrict' }),
  status: subscriptionStatus('status').notNull().default('active'),
  startedAt: date('started_at', { mode: 'string' }).notNull(),
  renewsAt: date('renews_at', { mode: 'string' }),
  note: text('note'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [uniqueIndex('subscriptions_client_uq').on(t.clientId)])

// ----- Integrations (CRM / webhooks) -----

export const integrations = pgTable('integrations', {
  id: id(),
  organizationId: orgId(),
  clientId: clientId(),
  kind: text('kind').notNull(), // webhook (Zapier/Make/GoHighLevel/any) | hubspot | … (provider registry)
  name: text('name').notNull(),
  // Non-secret settings (e.g. destination URL). Secrets live encrypted in secretEnc.
  config: jsonb('config').$type<Record<string, string>>().notNull().default({}),
  secretEnc: text('secret_enc'),
  events: text('events').array().notNull(),
  active: boolean('active').notNull().default(true),
  lastDeliveredAt: timestamp('last_delivered_at', { withTimezone: true }),
  lastError: text('last_error'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index('integrations_client_idx').on(t.clientId)])

export const webhookDeliveries = pgTable('webhook_deliveries', {
  id: id(),
  organizationId: orgId(),
  clientId: clientId(),
  integrationId: uuid('integration_id').notNull().references(() => integrations.id, { onDelete: 'cascade' }),
  event: text('event').notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  status: text('status').notNull().default('pending'), // pending | running | sent | failed
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).notNull().defaultNow(),
  responseStatus: integer('response_status'),
  error: text('error'),
  deliveredAt: timestamp('delivered_at', { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [
  index('deliveries_due_idx').on(t.status, t.nextAttemptAt),
  index('deliveries_integration_idx').on(t.integrationId, t.createdAt),
])

// ----- Call tracking -----

export const trackingNumbers = pgTable('tracking_numbers', {
  id: id(),
  organizationId: orgId(),
  clientId: clientId(),
  campaignId: uuid('campaign_id').references(() => campaigns.id, { onDelete: 'set null' }),
  phoneE164: text('phone_e164').notNull(),
  forwardToE164: text('forward_to_e164').notNull(),
  label: text('label'),
  provider: text('provider').notNull().default('twilio'),
  active: boolean('active').notNull().default(true),
  createdAt: createdAt(),
}, (t) => [uniqueIndex('tracking_numbers_phone_uq').on(t.phoneE164)])

export const calls = pgTable('calls', {
  id: id(),
  organizationId: orgId(),
  clientId: clientId(),
  campaignId: uuid('campaign_id').references(() => campaigns.id, { onDelete: 'set null' }),
  trackingNumberId: uuid('tracking_number_id').references(() => trackingNumbers.id, { onDelete: 'set null' }),
  leadId: uuid('lead_id').references(() => leads.id, { onDelete: 'set null' }),
  providerCallId: text('provider_call_id').notNull(),
  callerE164: text('caller_e164'),
  callerName: text('caller_name'),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  durationSeconds: integer('duration_seconds'),
  status: text('status').notNull(), // ringing | completed | no-answer | busy | failed | canceled
  outcome: text('outcome'), // set by the team
  qualified: boolean('qualified'),
  appointmentGenerated: boolean('appointment_generated').notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  uniqueIndex('calls_provider_id_uq').on(t.providerCallId),
  index('calls_client_started_idx').on(t.clientId, t.startedAt),
  index('calls_campaign_idx').on(t.campaignId),
])

// ----- Landing pages -----

export type LandingContent = {
  headline: string
  subheadline: string
  heroImageUrl: string
  ctaText: string
  showPhone: boolean
  trustBadges: string[]
  services: { title: string; text: string }[]
  reviews: { name: string; text: string; rating: number }[]
  faq: { q: string; a: string }[]
  serviceArea: string
  sections: { heading: string; body: string }[]
  accent: string
}

export const landingPages = pgTable('landing_pages', {
  id: id(),
  organizationId: orgId(),
  clientId: clientId(),
  campaignId: uuid('campaign_id').notNull().references(() => campaigns.id, { onDelete: 'cascade' }),
  slug: text('slug').notNull(),
  status: text('status').notNull().default('draft'), // draft | published
  content: jsonb('content').$type<LandingContent>().notNull(),
  metaTitle: text('meta_title'),
  metaDescription: text('meta_description'),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  uniqueIndex('landing_pages_slug_uq').on(t.slug),
  uniqueIndex('landing_pages_campaign_uq').on(t.campaignId),
])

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
export type Message = typeof messages.$inferSelect
export type Job = typeof scheduledJobs.$inferSelect
export type Staff = typeof staff.$inferSelect
export type AppointmentType = typeof appointmentTypes.$inferSelect
export type Appointment = typeof appointments.$inferSelect
export type Package = typeof packages.$inferSelect
export type Subscription = typeof subscriptions.$inferSelect
export type Integration = typeof integrations.$inferSelect
export type Delivery = typeof webhookDeliveries.$inferSelect
export type TrackingNumber = typeof trackingNumbers.$inferSelect
export type Call = typeof calls.$inferSelect
export type LandingPage = typeof landingPages.$inferSelect
export type SpendEntry = typeof campaignSpend.$inferSelect
export type AppointmentStatus = (typeof appointmentStatus.enumValues)[number]
export type Campaign = typeof campaigns.$inferSelect
export type Client = typeof clients.$inferSelect
export type User = typeof users.$inferSelect
export type LeadStatus = (typeof leadStatus.enumValues)[number]
export type UserRole = (typeof userRole.enumValues)[number]
