# Agentix Lead Platform

Lead capture → attribution → dashboard for Agentix clients. Plan and roadmap: [`../docs/lead-platform-plan.md`](../docs/lead-platform-plan.md).

**Stack:** Next.js 15 (App Router, server actions) · Postgres via Drizzle (Neon in production, embedded PGlite locally) · Auth.js credentials with our own `users` table · Zod · Tailwind 4 · Recharts · Vitest + Playwright.

## Local development

```bash
npm install
cp .env.example .env.local          # then set AUTH_SECRET (npx auth secret)
npx tsx --env-file=.env.local src/db/bootstrap.ts --org "Agentix Web Solutions" --name "Your Name" --email you@example.com
npm run dev                          # http://localhost:3100 — open the printed /invite link to set your password
```

With no `DATABASE_URL`, data lives in `./.data/pglite` and migrations run automatically. Stop the dev server before running the bootstrap script (PGlite allows one process at a time).

## Checks

```bash
npm run typecheck && npm run lint && npm test   # unit + tenant-isolation tests (in-memory Postgres)
npx next build && npm run test:e2e             # full browser flow against a production build
```

## Deploying (Vercel + Neon)

1. Create a Neon database; create a Vercel project with root directory `platform/`.
2. Set env vars: `DATABASE_URL`, `AUTH_SECRET`, `CRON_SECRET`, `APP_URL=https://app.agentixwebsolutions.com`, `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM`, `PUBLIC_FORM_ORIGINS` (agency + client site origins, or `*`).
3. `DATABASE_URL=... npm run db:migrate`, then run the bootstrap script with `DATABASE_URL` set.
4. Point `app.agentixwebsolutions.com` (Cloudflare CNAME → Vercel) at the project.
5. In the app: create client "Agentix Web Solutions" → campaign "Agency website" with fields `name, phone, email, business, current_website, industry` (zip optional) → copy the form key into `agency/index.html` (`LEADS.key`) and redeploy the agency site.

## Go-live checklist

1. **Accounts:** Vercel **Pro** (the every-minute cron needs it; Hobby is non-commercial), Neon Postgres, Resend (verify the `agentixwebsolutions.com` sending domain), Twilio (Messaging Service + **A2P 10DLC** registration — start early), Anthropic API key (optional, for AI summaries).
2. **Env vars** (Vercel → Project → Settings): `DATABASE_URL`, `AUTH_SECRET` (32+ random bytes), `APP_URL=https://app.agentixwebsolutions.com`, `CRON_SECRET`, `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM`, `SMS_PROVIDER=twilio`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_MESSAGING_SERVICE_SID`, `PUBLIC_FORM_ORIGINS`, optionally `AI_PROVIDER=anthropic` + `ANTHROPIC_API_KEY`. Never set `WEBHOOK_ALLOW_PRIVATE` in production.
3. **Database:** `DATABASE_URL=… npm run db:migrate`, then `npm run db:bootstrap -- --org "Agentix Web Solutions" --name "…" --email …` and open the printed link to set your password. Lost access later: `npx tsx src/db/reset-link.ts <email>`.
4. **Domain:** Cloudflare CNAME `app` → Vercel; add the domain in Vercel. Landing pages live at `https://app.agentixwebsolutions.com/p/<slug>`.
5. **Twilio webhooks:** messaging number/service "A message comes in" → `POST /api/webhooks/twilio/sms`; each tracking number "A call comes in" → `POST /api/webhooks/twilio/voice`.
6. **In the app:** Agency admin → Packages (set prices) → client "Agentix Web Solutions" → campaigns "Agency website" (fields `name, phone, email, business, current_website, industry`) and "Lead system demos" (fields `name, phone, email, business, industry, leads_per_month`; ZIP optional) → paste their form keys into `agency/index.html` and `agency/lead-system.html` (`LEADS.key`) → redeploy the agency site.
7. **Smoke test:** submit both agency forms, check the alert email, the instant text (after A2P approval), a booking via the link, and the dashboard.

Security notes and accepted risks: [`../docs/security-review.md`](../docs/security-review.md).

## How tenancy is enforced

- Every client-data row has `organization_id` + `client_id`. All reads/writes go through `tenantWhere(ctx, table)` (`src/lib/tenant.ts`).
- `ctx` comes from the session user re-read from the DB on every request (disabling a user cuts access immediately). Client users are pinned to their `client_id`; a `client` query param can narrow but never widen access.
- Foreign IDs return 404, never 403, so existence isn't leaked.
- Public lead intake resolves the tenant from an unguessable campaign key (`ck_…`, rotatable), is rate limited per IP, size-capped, honeypotted (`ax_hp`), deduplicated for 10 minutes and validated against the campaign's configured required fields.

## Connecting forms

- **Hosted form:** `/f/<campaign key>` — mobile-first, captures UTM/GCLID. Use it as the campaign link in ads and emails.
- **Any website:** campaign page → "Copy embed code".
- **Agency templates:** set `leadForm.key` in `templates/*/src/site.config.ts`. Without a key, forms fall back to emailing `site.email`, so no lead is lost.

## Qualification & follow-up (M2)

- **Rules** (campaign → Qualification): per form field — *must be one of* (ZIP accepts 3-digit prefixes), *disqualify if one of*, *must be answered*. Any fail → Not qualified; any unanswered → Potentially qualified; all pass → Qualified. Rules only read what the customer typed (or staff entered — labelled "entered by team").
- **AI** (optional, `AI_PROVIDER=anthropic`): Claude (`claude-opus-5-5`, structured output, server-side refusal fallback) writes an internal summary and lists anything it *inferred*, each with the customer's words as basis. It never overrides a rule; only when a campaign has no rules does its recommendation set the status, labelled as an AI assessment.
- **Follow-up** (campaign → Follow-up): up to 10 text/email steps with delays. Queued in `scheduled_jobs` at capture; the first due step runs right after the form response (`after()`), the rest via cron. Stops on: appointment booked / proposal / won / lost, opt-out (STOP or email unsubscribe), lead reply (configurable), lead paused, campaign or client paused, Not qualified (configurable). Texts only 8am–9pm client time and only with recorded consent; "Reply STOP to opt out." is added to the first text. Failed sends retry 3× with backoff. Concurrent runners are safe (`FOR UPDATE SKIP LOCKED`).
- **Twilio setup:** buy a number / create a Messaging Service, complete **A2P 10DLC** registration, set the env vars above, and point the number's "A message comes in" webhook to `POST {APP_URL}/api/webhooks/twilio/sms` (signature-verified). STOP/START are recorded in `sms_opt_outs` and apply across all clients.

## Appointments (M3)

- **Setup** (Appointments → Booking settings, per client): team members (each has their own calendar) and appointment types — length, gap between appointments, start-time interval, minimum notice, how far ahead, location (customer's property / our location / phone / video), weekly hours in the client's time zone, and who can take them. With no team members, the client has one shared calendar.
- **Self-booking:** every lead has a signed link `/book/<token>` — pick a day and time on their phone, add it to their calendar (.ics), reschedule or cancel. Follow-up messages get it via `{{booking_link}}` ("Pick a time here: …", or "Call us at … to pick a time" when booking isn't set up). A campaign can pin one appointment type (campaign → Settings → Booking).
- **Team:** Appointments agenda (upcoming / next 7 days / past 30), book or move from the lead page (live availability, optional team member), mark confirmed / completed / no-show / cancelled (cancelling notifies the customer). The dashboard shows the next appointments.
- **Rules:** bookings are serialised per client with a Postgres advisory lock and re-checked against live availability, so a slot can't be double-booked; buffers apply on both sides. Booking sets the lead to Appointment Booked and stops follow-up; completing sets Appointment Completed. Statuses: scheduled, confirmed, rescheduled, completed, no-show, cancelled.
- **Messages:** instant confirmation (text if allowed, else email), reminders 24 h and 2 h before (quiet hours respected; skipped if the appointment changed or is under 30 min away), and change/cancel notices.

## Reporting (M4)

- **Funnel:** form page visits → started the form → leads → qualified → appointment booked → completed → proposal → won, with conversion between stages. Visits and form starts come from anonymous beacons (`/api/public/track`, random per-browser id, no IP stored, bots ignored) on hosted forms and embeds; other lead sources start at the Leads stage.
- **Spend** (campaign → Spend, agency only): amount per date range, optionally tied to a lead source (e.g. `google`). Prorated by day into any report period. Drives cost per lead / appointment / win and ROAS.
- **Revenue:** the actual "Won amount" on the lead when recorded, otherwise the estimated job value — always labelled as an estimate.
- **Reports page:** presets (this/last month, 30/90 days, year), client and campaign filters, totals, funnel, by-source and by-campaign tables. CSV export of leads (formula-safe, capped at 500 rows, audited).
- **Monthly client report:** `/reports/monthly` — printable / save as PDF, month-over-month changes, "Email to client". Sent automatically on the 1st (client time zone) to each active client's alert emails, once per month (checked hourly by the cron job).

## Packages, integrations, calls, landing pages, admin (M5)

- **Packages** (Agency admin → Packages, owner only): your prices, billing interval and included features (qualification, follow-up, booking, CRM, call tracking, landing pages, advanced reporting). Assign one per client on the client page. No package = unrestricted (agency-managed); *past due* keeps working; *canceled* switches automation off. Billing status is tracked manually — no payment processor is connected.
- **Integrations** (agency): webhook connector for Zapier / Make / GoHighLevel inbound webhooks / any endpoint. Events: lead created/updated/status changed, note added, appointment created/updated, call completed. JSON is signed in `X-Agentix-Signature: t=<unix>,v1=<hex HMAC-SHA256 of "t.body">` with a per-webhook secret (shown once, stored AES-256-GCM encrypted). Destinations must be public https (private/metadata IPs blocked, no redirects). Durable queue with retries over ~8 hours; test button and delivery log. `CrmProvider` interface + registry; HubSpot/Salesforce/Pipedrive native connectors are slots for later.
- **Call tracking:** add Twilio numbers per client (and campaign) on the Calls page; point each number's "A call comes in" webhook to `POST {APP_URL}/api/webhooks/twilio/voice`. Calls are forwarded (always — even if the package lapses), logged with duration, linked to an existing lead by caller number or create a phone lead (missed calls flagged for call-back). Team records outcome, qualified, appointment. No recording.
- **Landing pages** (campaign → Landing page): headline, hero image URL, trust badges, services, real reviews, FAQ, service area, custom sections, accent colour, search title/description. Public at `/p/<slug>` once published (drafts via signed preview link), with structured data, mobile call/quote bar, the campaign form and funnel tracking. Uses the campaign's tracking number when it has one.
- **Agency admin:** client overview (package, billing status, MRR, leads this month, live campaigns, failing webhooks) and audit log. One-click client impersonation is deliberately not offered.

## Not yet connected (needs credentials / later milestones)

- Payment processor (Stripe/Paddle per `docs/PAYMENTS.md` guidance) — subscription status is set by hand.
- Native HubSpot / Salesforce / Pipedrive connectors — use webhooks via Zapier/Make today.
- Buying/provisioning Twilio numbers from the app — buy in Twilio, then add here. `WEBHOOK_ALLOW_PRIVATE=1` exists only for local tests.

- Ad platform spend import (Google/Meta Ads APIs) — spend is entered manually for now.

- Google/Outlook calendar sync for team members (bookings are only in this app; customers get an .ics file).

- Email alerts and follow-up emails use the log provider until `RESEND_API_KEY` is set; texts use the log provider until `SMS_PROVIDER=twilio`. Logged messages show as "Logged (provider not connected)" in the conversation.
- AI summaries need `AI_PROVIDER=anthropic` + `ANTHROPIC_API_KEY`.
- Twilio delivery-status callbacks and inbound email replies are not processed yet.
- Invites produce a copy-paste link; automatic invite emails come with the email provider.
