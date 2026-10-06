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

## Not yet connected (needs credentials / later milestones)

- Email alerts and follow-up emails use the log provider until `RESEND_API_KEY` is set; texts use the log provider until `SMS_PROVIDER=twilio`. Logged messages show as "Logged (provider not connected)" in the conversation.
- AI summaries need `AI_PROVIDER=anthropic` + `ANTHROPIC_API_KEY`.
- Twilio delivery-status callbacks and inbound email replies are not processed yet.
- Invites produce a copy-paste link; automatic invite emails come with the email provider.
- Booking, CRM/webhooks, call tracking, cost-per-lead, landing-page builder and packages arrive in M3–M5 (see plan).
