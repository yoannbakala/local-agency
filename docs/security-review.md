# Lead platform — security review

_Reviewed 2026-10-14 on `feature/lead-platform` (M1–M6). Scope: `platform/`._

| Area | How it's handled | Verified by |
|---|---|---|
| Authentication | Auth.js credentials, scrypt password hashes, JWT session (12 h) carrying only the user id; role/tenant re-read from the DB on every request, so disabling a user cuts access immediately. Login rate-limited per email (10 / 15 min); identical error for unknown email and wrong password. | `core.test.ts` (auth), `security.test.ts` |
| Invites & password reset | One-time tokens, only a SHA-256 hash stored, 7-day expiry, single use. Reset links: self, agency staff (not the owner), or a client admin for their own client. Operator recovery script `src/db/reset-link.ts`. | `core.test.ts`, `security.test.ts` |
| Tenant isolation | Every client-data row carries `organization_id` + `client_id`; all reads/writes go through `tenantWhere(ctx, …)`; browser-supplied client ids can narrow but never widen; foreign ids return 404. | Isolation tests in every suite; E2E "other client cannot see this lead" |
| Authorization | Agency-only: clients, campaigns, spend, integrations, tracking numbers, landing pages, reports email. Owner-only: packages, adding agency staff. Enforced in `lib/*`, not just hidden in the UI. | Unit tests per module |
| Public endpoints | Lead intake, tracking beacon, hosted form, booking page, unsubscribe, landing pages: tenant resolved from unguessable keys or HMAC-signed links (purpose-bound: a booking link can't be used as an unsubscribe link); rate-limited; body size-capped; honeypot; required fields re-validated server-side. | `core`, `booking`, `reports`, `m5` tests |
| Input validation | Zod at every boundary (forms, JSON configs, public APIs); UUID params validated before queries. | Tests + typecheck |
| SQL injection | Drizzle query builder / parameterised `sql` templates only; LIKE wildcards escaped. | `core.test.ts` (`%` search) |
| XSS | React escaping; JSON-LD serialised with `<` escaped; embed snippet escapes labels; landing images restricted to https; colours validated as hex. | Code review |
| CSV export | Formula injection neutralised (`=`, `+`, `-`, `@`), scoped by tenant, capped, audited. | E2E `m4-reports` |
| CSRF | Server actions (Next.js origin check); Auth.js CSRF token; public APIs use no cookies. | Framework |
| Webhooks in | Twilio SMS/voice: `X-Twilio-Signature` HMAC verified against `APP_URL`; cron requires `Bearer CRON_SECRET` (constant-time compare). | `automation.test.ts`, E2E (forged requests → 401/403) |
| Webhooks out | HMAC-SHA256 signed with per-integration secret (shown once, AES-256-GCM at rest); https only; DNS-resolved IPs must be public (blocks localhost, RFC1918, link-local/metadata, CGNAT, IPv6 private); redirects not followed; 10 s timeout. | `m5.test.ts` |
| Secrets | Only in env vars; nothing exposed to the browser (no `NEXT_PUBLIC_*`); integration secrets encrypted with a key derived from `AUTH_SECRET`. | Code review |
| Messaging compliance | SMS only with recorded consent, 8am–9pm client time, STOP/START honoured across clients, unsubscribe link in emails, call recording off. | `automation.test.ts` |
| Privacy | No raw IPs stored (salted hash for leads only; none for tracking); tracking uses a random browser id; webhook payloads exclude internal fields. | Code review |
| Audit log | Client/campaign/user/spend/integration/package/subscription/tracking-number/landing changes, exports and reset links; viewable in Agency admin → Audit log. | E2E `m5-platform` |
| Headers | `nosniff`, `X-Frame-Options: DENY`, referrer policy, permissions policy; HSTS in production over https. | `next.config.ts` |
| Dependencies | `npm audit --omit=dev`: 0 vulnerabilities (PostCSS pinned via override). | CI step |

## Accepted risks / follow-ups

- **No Content-Security-Policy.** Next.js inline scripts need nonces; add a nonce-based CSP via middleware before handling payment data.
- **Public lead endpoint allows any origin by default** (`PUBLIC_FORM_ORIGINS=*`) so client sites can post. Narrow it once client domains are known; spam is limited by rate limits + honeypot. Add Cloudflare Turnstile if spam appears.
- **DNS rebinding window** between the webhook IP check and the request. Low risk (destinations are configured by agency staff); a fixed-IP egress proxy would close it.
- **No client impersonation** — deliberate; agency staff use a separate client login to see the client view.
- **Rate limiting is per IP/email in Postgres**; a distributed attacker can still send volume. Cloudflare in front of `app.` adds DDoS/WAF protection.
- **Booking/unsubscribe links don't expire** (they're per-lead and only allow booking or opting out). Rotate `AUTH_SECRET` to invalidate all of them if ever needed.
