# Rosy Cake Design — storefront & owner dashboard

Single-business pastry storefront and mobile-first operations dashboard for a Calgary cake studio.
English UI, CAD, America/Edmonton. Specs: `PRD.md`, `ARCHITECTURE.md`, `DESIGN.md`, `WORKFLOWS.md`, `AGENTS.md`, `TASKS.md` (progress + blockers).

> **Status: mock demo.** All orders, contacts, prices and payments are fictional. No real payment,
> email or WhatsApp message is ever sent in mock mode. Not production-ready — see `TASKS.md`.

## Run locally (mock mode)

Requires Node.js 20.9+ (tested with Node 22).

```bash
npm install
cp .env.example .env.local        # Windows: copy .env.example .env.local
npm run dev                       # http://localhost:3000
```

- Storefront: `/`, `/menu`, `/custom`, `/track/demo-track-ava-celebration-cake` (demo order)
- Owner dashboard: `/admin` — password = `ADMIN_DEMO_PASSWORD` (default `demo-owner-pass` if unset)
- Mock data is stored in `.data/mock-db.json` (customer photos in `.data/uploads/`). Reset it from **Settings → Reset demo data** or by deleting `.data/`.
- Simulate the reminder cron: `curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/reminders` — sent messages appear in **Communications → Outbox**.

## Checks

```bash
npm run lint
npm run typecheck
npm test          # vitest: domain + service tests
npm run build
npm run check     # all four
```

## Hosted Supabase (decision: Supabase online, no local database)

1. Create a project at supabase.com (region close to Calgary, e.g. `ca-central-1` if offered). Use a **separate test project** first; production comes later.
2. **Project Settings → API**: copy into `.env.local` (and later into Vercel env vars):
   - `NEXT_PUBLIC_SUPABASE_URL` — Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — anon / publishable key
   - `SUPABASE_SERVICE_ROLE_KEY` — service_role / secret key (server only, never in the browser or chat)
3. **Apply the schema**: Supabase dashboard → **SQL Editor** → paste `supabase/migrations/20261220120000_init.sql` → Run.
   (Alternative: `npx supabase link --project-ref <ref>` then `npx supabase db push`.)
4. Optional fictional catalogue for the test project: run `supabase/seed.sql` in the SQL Editor.
5. **Authentication → Users → Invite user** for the owner, then in SQL Editor:
   `insert into admin_profiles (user_id) values ('<the user's uuid>');`
6. Keep `APP_MODE=mock` until the Supabase repository adapter lands (tracked in `TASKS.md`). The app refuses to start the data layer in live mode before that.

## Changing things without code

`/admin/settings` (no redeploy): business name, contact details, home headline, lead time, daily capacity, deposit %, tax % and label, balance due days, delivery fee, blocked dates, Interac email, brand colours (validated hex), AI provider/model (approved registry only) and assistant instructions, WhatsApp auto-reply kill switch.
`/admin/catalogue`: names, summaries, prices, lead times, published/featured.
Environment only (bootstrap): `APP_MODE`, `LIVE_SENDS_ENABLED`, secrets, Supabase keys.

## Providers — mock vs live

| Provider | Mock (default) | Live requirements | Tested live? |
|---|---|---|---|
| Stripe Checkout | `/checkout/mock` signed session, simulates webhook | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, webhook → `/api/webhooks/stripe` (`checkout.session.completed`) | **No** |
| Resend email | written to the Outbox | `RESEND_API_KEY`, `EMAIL_FROM` on a verified domain | **No** |
| WhatsApp (Meta Cloud API) | signature + parsing tested with fixtures | `META_APP_SECRET`, `META_VERIFY_TOKEN`, webhook → `/api/webhooks/meta`, coexistence onboarding | **No** |
| AI assistant | `mock-assistant` | provider credentials (phase 4) | **No** |

Live sends require **both** `APP_MODE=live` and `LIVE_SENDS_ENABLED=true`. Test each provider in its test mode first.

## Deploy (Vercel)

1. Import the repository in Vercel; set every variable from `.env.example` (Production and Preview separately; Preview must point to the test Supabase project).
2. `vercel.json` schedules `/api/cron/reminders` daily at 15:00 UTC (08:00/09:00 Calgary). Vercel sends `Authorization: Bearer $CRON_SECRET`.
3. Rollback: Vercel → Deployments → previous deployment → **Promote to Production**. Database changes are forward-only migrations; take a Supabase backup before applying one.

## Layout

```
app/(public)        storefront: home, menu, product, custom request, tracking, mock checkout, policies
app/admin           owner dashboard (login, overview, orders, catalogue, contacts, promotions, communications, settings)
app/api             requests upload, webhooks (stripe, meta), cron, admin files (invoice PDF, media, CSV)
lib/domain          pure rules: money, dates, statuses, payments, promotions, consent, reminders, uploads
lib/services        transactional use-cases over the store
lib/providers       payment / email / WhatsApp / AI adapters with mock twins
lib/db              mock store (serialised transactions) — Supabase adapter pending
supabase/           migration (schema, RLS, RPCs, buckets) and fictional seed
fixtures/           fictional demo data
tests/              vitest
```
