import { z } from 'zod'
import { leadStatus, campaignStatus, clientStatus } from '@/db/schema'

const str = (max: number) => z.string().trim().max(max)
const optStr = (max: number) => str(max).optional().transform((v) => (v ? v : undefined))
const email = z.string().trim().toLowerCase().email().max(254)

export const LEAD_STATUSES = leadStatus.enumValues
export const CAMPAIGN_STATUSES = campaignStatus.enumValues
export const CLIENT_STATUSES = clientStatus.enumValues

export const attributionSchema = z.object({
  utm_source: optStr(200),
  utm_medium: optStr(200),
  utm_campaign: optStr(200),
  utm_content: optStr(200),
  utm_term: optStr(200),
  gclid: optStr(300),
  landing_page_url: optStr(2000),
  referrer: optStr(2000),
}).partial().default({})

export const publicLeadSchema = z.object({
  key: z.string().trim().min(8).max(64),
  name: str(120).min(1, 'Name is required'),
  email: email.optional().or(z.literal('').transform(() => undefined)),
  phone: optStr(40).refine((v) => !v || v.replace(/\D/g, '').length >= 7, 'Enter a valid phone number'),
  zip: optStr(12),
  address: optStr(300),
  service: optStr(200),
  message: optStr(5000),
  consent: optStr(1000),
  fields: z.record(str(60), str(2000)).refine((r) => Object.keys(r).length <= 30, 'Too many fields').default({}),
  attribution: attributionSchema,
  // Honeypot: real visitors never fill this hidden field.
  ax_hp: z.string().max(500).optional(),
}).refine((v) => v.email || v.phone, { message: 'Provide a phone number or email', path: ['phone'] })

export type PublicLeadInput = z.input<typeof publicLeadSchema>

export const manualLeadSchema = z.object({
  clientId: z.string().uuid(),
  campaignId: z.string().uuid().optional().or(z.literal('').transform(() => undefined)),
  name: str(120).min(1, 'Name is required'),
  email: email.optional().or(z.literal('').transform(() => undefined)),
  phone: optStr(40),
  address: optStr(300),
  zip: optStr(12),
  service: optStr(200),
  source: str(60).min(1).default('manual'),
  estimatedValue: z.coerce.number().min(0).max(100_000_000).optional(),
  message: optStr(5000),
  smsConsent: z.boolean().default(false),
})

export const manualMessageSchema = z.object({
  channel: z.enum(['sms', 'email']),
  subject: optStr(200),
  body: str(1600).min(1, 'Write a message'),
})

export const leadUpdateSchema = z.object({
  status: z.enum(LEAD_STATUSES).optional(),
  assignedUserId: z.string().uuid().nullable().optional(),
  estimatedValue: z.coerce.number().min(0).max(100_000_000).nullable().optional(),
  nextFollowUpAt: z.coerce.date().nullable().optional(),
  serviceRequested: optStr(200),
  qualificationStatus: z.enum(['qualified', 'potentially_qualified', 'not_qualified']).optional(),
  revenue: z.coerce.number().min(0).max(100_000_000).nullable().optional(),
})

export const noteSchema = z.object({ body: str(5000).min(1, 'Note cannot be empty') })

export const formFieldSchema = z.object({
  name: z.string().trim().regex(/^[a-z][a-z0-9_]{0,39}$/, 'Use lowercase letters, numbers, underscores'),
  label: str(80).min(1),
  type: z.enum(['text', 'email', 'tel', 'zip', 'textarea', 'select']),
  required: z.boolean(),
  options: z.array(str(80)).max(30).optional(),
})

export const clientSchema = z.object({
  name: str(120).min(1, 'Name is required'),
  industry: str(60).min(1, 'Industry is required'),
  timezone: str(60).refine((tz) => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true } catch { return false } }, 'Unknown time zone'),
  phone: optStr(40),
  website: optStr(300),
  notificationEmails: z.array(email).max(10).default([]),
  status: z.enum(CLIENT_STATUSES).default('active'),
})

export const campaignSchema = z.object({
  clientId: z.string().uuid(),
  name: str(120).min(1, 'Name is required'),
  industry: str(60).min(1),
  service: optStr(200),
  location: optStr(200),
  leadSource: str(60).min(1).default('website'),
  status: z.enum(CAMPAIGN_STATUSES).default('draft'),
  avgJobValue: z.coerce.number().min(0).max(100_000_000).optional(),
  notifyEmails: z.array(email).max(10).default([]),
  formFields: z.array(formFieldSchema).min(1).max(30),
})

const criterionSchema = z.object({
  id: z.string().min(1).max(40),
  label: str(80).min(1, 'Give each rule a label'),
  field: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/, 'Choose a form field'),
  rule: z.enum(['must_be_provided', 'must_be_one_of', 'disqualify_if_one_of']),
  values: z.array(str(100)).max(200),
}).refine((c) => c.rule === 'must_be_provided' || c.values.length > 0, { message: 'Add at least one value', path: ['values'] })

export const qualificationConfigSchema = z.object({
  criteria: z.array(criterionSchema).max(20),
  ai: z.object({ enabled: z.boolean(), instructions: z.string().trim().max(2000) }),
})

export const followUpConfigSchema = z.object({
  enabled: z.boolean(),
  stopOnReply: z.boolean(),
  skipNotQualified: z.boolean(),
  steps: z.array(z.object({
    delayMinutes: z.number().int().min(0).max(60 * 24 * 60),
    channel: z.enum(['sms', 'email']),
    subject: optStr(200),
    body: str(1600).min(1, 'Each step needs a message'),
  })).max(10),
})

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM')
const dayHours = z.array(z.object({ start: hhmm, end: hhmm }).refine((w) => w.start < w.end, { message: 'Closing time must be after opening time' })).max(4)

export const appointmentTypeSchema = z.object({
  name: str(80).min(1, 'Name is required'),
  description: optStr(500),
  durationMinutes: z.coerce.number().int().min(10).max(8 * 60),
  bufferMinutes: z.coerce.number().int().min(0).max(4 * 60),
  slotIntervalMinutes: z.coerce.number().int().min(5).max(4 * 60),
  minNoticeHours: z.coerce.number().int().min(0).max(14 * 24),
  maxDaysAhead: z.coerce.number().int().min(1).max(90),
  locationType: z.enum(['customer_address', 'business_address', 'phone', 'video']),
  locationDetail: optStr(300),
  schedule: z.object({ '0': dayHours, '1': dayHours, '2': dayHours, '3': dayHours, '4': dayHours, '5': dayHours, '6': dayHours }),
  staffIds: z.array(z.string().uuid()).max(50).default([]),
  active: z.boolean().default(true),
})

export const staffSchema = z.object({
  name: str(80).min(1, 'Name is required'),
  email: email.optional().or(z.literal('').transform(() => undefined)),
  phone: optStr(40),
  active: z.boolean().default(true),
})

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date').refine((d) => !Number.isNaN(Date.parse(d)), 'Use a real date')

export const spendSchema = z.object({
  periodStart: isoDay,
  periodEnd: isoDay,
  amount: z.coerce.number().min(0, 'Amount can’t be negative').max(10_000_000),
  source: optStr(60),
  note: optStr(300),
}).refine((s) => s.periodEnd >= s.periodStart, { message: 'End date must be on or after the start date', path: ['periodEnd'] })

export const trackSchema = z.object({
  key: z.string().trim().min(8).max(64),
  type: z.enum(['visit', 'form_start']),
  visitorId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
  utm_source: optStr(200),
  utm_medium: optStr(200),
  utm_campaign: optStr(200),
})

export const userInviteSchema = z.object({
  name: str(120).min(1),
  email,
  role: z.enum(['agency_member', 'client_admin', 'client_member']),
  clientId: z.string().uuid().optional(),
})

/** Splits a comma/newline separated list of emails. */
export const emailList = (raw: unknown) =>
  String(raw ?? '').split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean)

export const DEFAULT_FORM_FIELDS = [
  { name: 'name', label: 'Full name', type: 'text', required: true },
  { name: 'phone', label: 'Phone', type: 'tel', required: true },
  { name: 'email', label: 'Email', type: 'email', required: false },
  { name: 'zip', label: 'ZIP code', type: 'zip', required: true },
  { name: 'service', label: 'Service needed', type: 'text', required: false },
  { name: 'message', label: 'Project details', type: 'textarea', required: false },
] satisfies z.infer<typeof formFieldSchema>[]

/** Core fields map to lead columns; anything else lands in leads.fields. */
export const CORE_FIELDS = new Set(['name', 'email', 'phone', 'zip', 'address', 'service', 'message'])

/** Suggested niches (free text is allowed; this only powers autocomplete). */
export const INDUSTRIES = [
  'Roofing', 'HVAC', 'Plumbing', 'Electrical', 'Remodeling', 'Solar', 'Landscaping', 'General contracting',
  'Med spa', 'Dental', 'Personal injury law', 'Auto dealership', 'Insurance',
]

export const US_TIMEZONES = [
  'America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles',
  'America/Anchorage', 'Pacific/Honolulu',
]

// ----- M5 -----

const featureFlags = z.object({
  qualification: z.boolean(), followUp: z.boolean(), booking: z.boolean(), crm: z.boolean(),
  callTracking: z.boolean(), landingPages: z.boolean(), advancedReporting: z.boolean(),
}).partial()

export const packageSchema = z.object({
  name: str(60).min(1, 'Name is required'),
  description: optStr(300),
  price: z.coerce.number().min(0).max(1_000_000).nullable().optional(),
  setupFee: z.coerce.number().min(0).max(1_000_000).nullable().optional(),
  billingInterval: z.enum(['month', 'year', 'one_time']),
  features: featureFlags,
  active: z.boolean().default(true),
})

export const subscriptionSchema = z.object({
  packageId: z.string().uuid('Choose a package'),
  status: z.enum(['trialing', 'active', 'past_due', 'canceled']),
  startedAt: isoDay,
  renewsAt: isoDay.optional().or(z.literal('').transform(() => undefined)),
  note: optStr(300),
})

export const WEBHOOK_EVENTS = ['lead.created', 'lead.updated', 'lead.status_changed', 'note.added', 'appointment.created', 'appointment.updated', 'call.completed'] as const

export const webhookIntegrationSchema = z.object({
  name: str(80).min(1, 'Name is required'),
  url: z.string().trim().url('Enter a full https:// URL').max(2000),
  events: z.array(z.enum(WEBHOOK_EVENTS)).min(1, 'Pick at least one event'),
})

export const trackingNumberSchema = z.object({
  phone: str(40).min(7, 'Enter the tracking number'),
  forwardTo: str(40).min(7, 'Enter the number calls should ring'),
  label: optStr(80),
  campaignId: z.string().uuid().optional().or(z.literal('').transform(() => undefined)),
})

export const callUpdateSchema = z.object({
  outcome: optStr(80),
  qualified: z.enum(['yes', 'no', '']).optional().transform((v) => (v === 'yes' ? true : v === 'no' ? false : null)),
  appointmentGenerated: z.boolean().optional(),
})

const shortText = (n: number) => z.string().trim().max(n).default('')
export const landingContentSchema = z.object({
  headline: str(120).min(1, 'Add a headline'),
  subheadline: shortText(300),
  heroImageUrl: z.string().trim().max(1000).refine((u) => !u || /^https:\/\//.test(u), 'Image URL must start with https://').default(''),
  ctaText: str(40).min(1).default('Get my free estimate'),
  showPhone: z.boolean().default(true),
  trustBadges: z.array(str(60)).max(8).default([]),
  services: z.array(z.object({ title: str(80).min(1), text: shortText(400) })).max(12).default([]),
  reviews: z.array(z.object({ name: str(60).min(1), text: str(600).min(1), rating: z.coerce.number().int().min(1).max(5) })).max(12).default([]),
  faq: z.array(z.object({ q: str(200).min(1), a: str(1200).min(1) })).max(15).default([]),
  serviceArea: shortText(400),
  sections: z.array(z.object({ heading: str(120).min(1), body: str(3000).min(1) })).max(8).default([]),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex colour like #b8892b').default('#b8892b'),
})

export const landingPageSchema = z.object({
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])$/, 'Use 3–60 lowercase letters, numbers and dashes'),
  metaTitle: optStr(70),
  metaDescription: optStr(170),
  content: landingContentSchema,
})
