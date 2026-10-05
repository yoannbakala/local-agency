# Lead Platform Plan — Agentix Web Solutions

_Created 2026-10-04. Branch: `feature/lead-platform`. Code: `platform/`._

## The shift

| | Today | Combined |
|---|---|---|
| What we sell | 5-page site in 7 days | Sites + landing pages that capture, qualify, follow up and book appointments |
| Revenue | One-time | Build fee + monthly |
| Proof | "Look at this demo site" | "Submit a test lead and watch it hit your phone in 10 seconds" |
| Cold-email hook | "Your website could be better" | "How fast do you call back a new lead?" |

**Agentix is client #1.** Our own site, demo sites and outreach run through the platform.

## Packages (prices are configurable, not hard-coded — ballparks to test)

| Package | Includes | Starting hypothesis |
|---|---|---|
| Starter — Website + Lead Capture | 5-page site, working forms, lead dashboard, instant alert, basic report | $1.5–2.5k build + $99–199/mo |
| Growth — Lead Response System | Starter + AI qualification, auto follow-up, booking, reminders | $497–997/mo |
| Performance — Done-for-you lead gen | Growth + campaign landing pages, ad traffic, call tracking, CRM sync, attribution | $1.5k+/mo + client-paid ad spend |

Lead with Starter, sell Growth. Don't sell Performance until we've run paid traffic ourselves.

## Site & domains

- `agentixwebsolutions.com` — marketing site (static, stays fast)
- `app.agentixwebsolutions.com` — dashboards (agency + client)
- `go.agentixwebsolutions.com/p/<slug>` — campaign landing pages; client domains later

Site changes: fix the contact form (it currently discards submissions), new outcome-focused hero, how-it-works, packages, industries, live demo (separate demo tenant, labelled), no fake case studies or guarantees.

## Templates

All template contact forms are fake (`e.preventDefault(); setSubmitted(true)`). One shared submit helper posts form + UTM/GCLID to the platform's public lead endpoint with a campaign key. Every demo becomes a live demo; every client site ships Starter-ready.

## Outreach

1. Speed-to-lead angle (only claim what we actually tested on their form).
2. Outbound links go to tracked `go.` landing pages.
3. Explee replies are logged as leads in our own dashboard.
4. Phone-first local outreach uses the live demo as the reason to call.
5. Greg Groppoli (Oct 17): personalised Growth demo.

## Compliance — before any client leads get texts

- A2P 10DLC registration (start early, takes days–weeks); consent text on forms; STOP handling.
- TCPA: automated texts/calls only to people who submitted with consent. Never cold lists.
- CAN-SPAM in follow-up email (address + unsubscribe).
- Call recording consent varies by state (IL is all-party) — off by default.
- Contract: client owns leads, data-processing clause, no-guarantee clause. Lawyer review once.

## Client delivery SOP

1. Kickoff: services, area, qualification criteria, hours, staff, avg job value.
2. Create client → campaign → rules → follow-up → booking settings.
3. Site/landing page live with tracked form (7-day build).
4. End-to-end test with test leads.
5. Invite client users (they see only their data).
6. Monthly auto-report + 15-min review call.

## Technical plan

Stack: Next.js 15 (App Router, server actions) in `platform/`, Postgres (Neon in prod, PGlite locally/tests) via Drizzle, Zod, Auth.js (credentials, own users/memberships tables), Recharts, Vitest + Playwright. Tenant isolation enforced server-side: every client-data row carries `organization_id` + `client_id`, and every query is scoped from the session, never from browser-supplied IDs.

| Milestone | Builds | Business unlock |
|---|---|---|
| M1 Capture | DB, auth/tenants, clients, campaigns, public lead endpoint + attribution, lead table/kanban/detail, instant alert, agency form fix, template form helper | Sell Starter; stop losing our own leads |
| M2 Respond | Qualification rules + AI summary (supplied vs inferred), follow-up sequences, SMS/email providers | Growth demo |
| M3 Book | Availability, staff, buffers, time zones, booking page, reminders | Growth complete (Oct 17) |
| M4 Prove | Funnel analytics, attribution, CPL/CPA, labelled estimates, monthly report | Retention |
| M5 Scale | Landing-page builder, CRM webhooks, call tracking, packages, agency admin, audit log | Sell Performance |
| M6 Polish | Public marketing pages, E2E, security review, deploy | Launch |

## Running costs

Vercel Pro ~$20/mo (Hobby is non-commercial), Neon free tier, Resend free tier, Twilio pennies/SMS + A2P fees, AI ~1¢/lead. ≈ $25–50/mo before the first client.

## Timeline

| Week | Business | Build |
|---|---|---|
| Oct 5 | Start A2P registration; trim Explee spend until new angle ready | M1 |
| Oct 12 | Test-lead audits of 20 local contractors; prep Greg demo | M2 + M3 |
| Oct 17 | Greg follow-up with live Growth demo | — |
| Oct 19 | Relaunch Explee with new angle + tracked links; site refresh | M4 |
| Late Oct–Nov | First Starter/Growth client | M5 + M6 |

Success signals: reply rate vs 0.55% baseline, demo→call rate, first paid client by end of November, lead-to-first-contact under 1 minute.

## Open decisions

- Confirm `app.` / `go.` subdomains on Cloudflare.
- Public package prices vs "Book a call".
