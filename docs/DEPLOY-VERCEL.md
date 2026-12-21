# Going live at rosycake.com on Vercel

**Canonical address: https://www.rosycake.com** (rosycake.com redirects to www; `APP_URL` uses the www form).

**Status 2026-12-21:** deployed to production from the owner's PC with the Vercel CLI (`vercel deploy --prod`, owner's approval), project `rosy-cake-design`; `APP_MODE=live`, `SITE_OPEN=false` and `APP_URL=https://www.rosycake.com` set in Production. Live at https://www.rosycake.com and https://rosy-cake-design.vercel.app, closed (Opening soon, noindex, no orders). The GitHub link of the Vercel project could not see the private repository (Vercel GitHub app access); CLI deploys are used until that is fixed.

Prepared 2026-12-21. Nothing here has been done yet: the owner creates the accounts, pastes the
secret values and changes DNS. Claude never sees or handles the secret values.

## What is already ready in the code

- Next.js 16 app, builds with `next build` (checked: typecheck, lint, tests, build).
- Node.js: `package.json` → `"engines": { "node": "24.x" }` (Vercel uses Node 24).
- Scheduled jobs in `vercel.json` (Vercel Cron, protected by `Authorization: Bearer $CRON_SECRET`):
  - `/api/cron/reminders` every day at 15:00 UTC (08:00/09:00 Calgary): payment reminders.
  - `/api/cron/campaigns` every day at 16:30 UTC: campaign batches.
- Live mode does not use the local `.data/` folder: data lives in Supabase (tables) and photos in
  Supabase Storage (buckets `private` and `catalogue`).
- All absolute links (canonical, sitemap, robots, previews, structured data, `/llms.txt`, pay links)
  come from `APP_URL`.
- **Opening switch** `SITE_OPEN`: while it is not `true` in live mode, the whole site is hidden from
  search engines (`robots.txt` disallow + noindex), every public page shows « Bientôt / Opening
  soon », and orders and custom requests are refused with a polite message. The admin works
  normally. The owner opens the shop by setting `SITE_OPEN=true` and redeploying.
  (Chosen over Vercel Deployment Protection: protecting the production domain needs a paid
  add-on, and the switch also keeps orders closed.)

## Environment variables (Vercel → Project → Settings → Environment Variables, Production)

Values come from the owner's `.env.local`, pasted by the owner. Never in chat, never in GitHub.

| Name | Secret? | Value |
|---|---|---|
| `APP_MODE` | no | `live` |
| `LIVE_SENDS_ENABLED` | no | `false` for now (no real emails, WhatsApp or charges) |
| `SITE_OPEN` | no | `false` until opening day, then `true` |
| `APP_URL` | no | `https://www.rosycake.com` |
| `NEXT_PUBLIC_SUPABASE_URL` | no (public) | from `.env.local` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | no (public) | from `.env.local` |
| `SUPABASE_SECRET_KEY` | **yes** | from `.env.local` |
| `ENCRYPTION_MASTER_KEY` | **yes** | from `.env.local` (must be the same value, or stored provider keys can no longer be read) |
| `SESSION_SECRET` | **yes** | from `.env.local` |
| `CRON_SECRET` | **yes** | from `.env.local` |
| `MOCK_WEBHOOK_SECRET` | **yes** | from `.env.local` |

Not needed in Vercel: `ADMIN_DEMO_PASSWORD` (demo mode only), `MOCK_DATA_DIR`. Provider keys
(Stripe, Resend, Meta, AI Gateway) are entered later in Admin → Settings → Integrations (encrypted),
or as Vercel variables with the names in `.env.example`.

## Owner steps (in order)

1. Sign in at vercel.com with GitHub (the account that can see `Jo-Owalski/rosy-cake-design`).
2. Add New → Project → import `Jo-Owalski/rosy-cake-design`. Framework: Next.js (detected). Leave the
   build settings as they are.
3. Before the first deploy, add the variables above (Production), pasting the values from your
   `.env.local` yourself.
4. Deploy. You get a `….vercel.app` address: open it and check the « Bientôt » banner.
5. Domain: Project → Settings → Domains → add `rosycake.com` and `www.rosycake.com`. Vercel shows the
   DNS records to create at your domain registrar (usually an `A` record for `rosycake.com` and a
   `CNAME` for `www`). Create them at the registrar; HTTPS is automatic once they propagate.
6. Supabase → Authentication → URL Configuration:
   - Site URL: `https://www.rosycake.com`
   - Redirect URLs: add `https://www.rosycake.com/**` (keep `http://localhost:3000/**` for local tests).
7. Sign in at `https://www.rosycake.com/fr/auth/login` with your admin account to check.

## Later (each when that service is set up)

- Stripe (test mode first): webhook endpoint `https://www.rosycake.com/api/webhooks/stripe` with these
  events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
  `charge.refunded`, `charge.dispute.created`, `charge.dispute.closed`. Enter `STRIPE_SECRET_KEY` and
  `STRIPE_WEBHOOK_SECRET` in Admin → Integrations (encrypted) or as Vercel variables. A **test** key
  (`sk_test_…`) is used as soon as `APP_MODE=live`, even with `LIVE_SENDS_ENABLED=false` (no real
  money, no real messages); a **live** key (`sk_live_…`) is used only once `LIVE_SENDS_ENABLED=true`.
  Refunds from the admin go to Stripe; refunds made in the Stripe dashboard and card disputes come
  back through the webhook (disputes flag the order and email the owner).
  No Stripe Invoicing and no Stripe Tax: the app issues its own invoices and computes tax (decision
  2026-12-21, to revisit with the accountant for per-product GST rules).
- Meta WhatsApp: webhook `https://www.rosycake.com/api/webhooks/meta`; submit the 3 templates after
  `APP_URL` is the real domain (the payment reminder button points to it).
- Resend: verify `rosycake.com` as sending domain (DNS records at the registrar); then admin
  invitations and password links can be emailed.
- Opening day: clean the test data (see TASKS.md), set `SITE_OPEN=true`, then
  `LIVE_SENDS_ENABLED=true` once Stripe, Resend and Meta are tested.

## Rollback

Vercel → Deployments → previous deployment → Promote to Production. Database changes are
forward-only migrations; take a Supabase backup before applying one.
