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
2. Set env vars: `DATABASE_URL`, `AUTH_SECRET`, `APP_URL=https://app.agentixwebsolutions.com`, `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM`, `PUBLIC_FORM_ORIGINS` (agency + client site origins, or `*`).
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

## Not yet connected (needs credentials / later milestones)

- Email alerts default to the log provider until `RESEND_API_KEY` is set.
- Invites produce a copy-paste link; automatic invite emails come with the email provider.
- AI qualification, follow-up, booking, CRM/webhooks, call tracking, cost-per-lead, landing-page builder and packages arrive in M2–M5 (see plan).
