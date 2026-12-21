# Rosy Cake Design — storefront & owner dashboard

Single-business pastry storefront and mobile-first operations dashboard for a Calgary cake studio.
English and French UI at `/en` and `/fr` (TASKS phase 8), CAD, America/Edmonton. Built on the official Next.js **with-supabase** starter with Next.js Commerce, shadcn/ui and Vercel AI Chatbot patterns (see `TASKS.md` → Upstream sources). Specs: `MASTER_PROMPT.md`, `PRD.md`, `ARCHITECTURE.md`, `DESIGN.md`, `WORKFLOWS.md`, `AGENTS.md`, `TASKS.md` (progress + blockers).

> **Status: mock demo.** All orders, contacts, prices and payments are fictional. No real payment,
> email or WhatsApp message is ever sent in mock mode. Not production-ready — see `TASKS.md`.

## Run locally (mock mode)

Requires Node.js 20.9+ (tested with Node 22).

```bash
npm install --legacy-peer-deps=false
cp .env.example .env.local        # Windows: copy .env.example .env.local
npm run dev                       # http://localhost:3000
```

- Storefront: `/`, `/menu`, `/custom`, `/track/demo-track-ava-celebration-cake` (demo order)
- Storefront: `/en` or `/fr` (`/` redirects by browser language). Owner dashboard: `/en/admin` or `/fr/admin` → `/{lang}/auth/login`. Without Supabase configured, a demo password is used: `ADMIN_DEMO_PASSWORD` (default `demo-owner-pass`). With Supabase configured, owners sign in with Supabase Auth (invite-only).
- Mock data is stored in `.data/mock-db.json` (customer photos in `.data/uploads/`). Reset it from **Settings → Reset demo data** or by deleting `.data/`.
- Simulate the reminder cron: `curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/reminders` — mock sends are recorded in the outbox (`.data/mock-db.json`). Campaign batches: `/api/cron/campaigns` with the same header.

## Checks

```bash
npm run lint
npm run typecheck
npm test          # vitest: domain, services, auth, AI takeover, webhooks, PDFs, cart, campaigns
npm run build
npm run check     # all four
# browser smoke (needs a running server and Chrome):
APP_URL=http://localhost:3000 npm start   # other terminal
CHROME_PATH="C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" BASE_URL=http://localhost:3000 npm run e2e
```

## Hosted Supabase (decision: Supabase online, no local database)

1. Create a project at supabase.com (region close to Calgary, e.g. `ca-central-1` if offered). Use a **separate test project** first; production comes later.
2. **Project Settings → API**: copy into `.env.local` (and later into Vercel env vars):
   - `NEXT_PUBLIC_SUPABASE_URL` — Project URL
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — publishable key (starter naming)
   - `SUPABASE_SECRET_KEY` — secret key (server only, never in the browser or chat)
3. **Apply the schema**: Supabase dashboard → **SQL Editor** → run `supabase/migrations/20261220120000_init.sql`, then `20261220130000_align_v2.sql`, in that order.
   (Alternative: `npx supabase link --project-ref <ref>` then `npx supabase db push`.)
4. Optional fictional catalogue for the test project: run `supabase/seed.sql` in the SQL Editor.
5. **Authentication → Users → Invite user** for the owner, then in SQL Editor:
   `insert into admin_profiles (user_id) values ('<the user's uuid>');`
6. As soon as the two public Supabase values are set, `/admin` uses Supabase Auth (the demo password stops working). Keep `APP_MODE=mock` until the migrations are applied (with the owner's go-ahead) and checked: every read and write goes through `lib/db/repos` (Supabase in live mode, the demo JSON store in mock mode); see `docs/SUPABASE-ADAPTER-PLAN.md`.

## Changing things without code

`/{lang}/admin/settings` (no redeploy), in tabs:
- **Business**: name, tagline, home texts, contact details, address, delivery area, opening hours, policies.
- **Orders & payments**: notice, booking window, daily capacity, unpaid hold, closed days, blocked dates, deposit %, deposit and balance deadlines, quote validity, reminder days (e.g. 7, 3, 1), tax label and rate (+ "confirmed by my accountant"), delivery fee, Interac email.
- **Brand**: colours (validated hex).
- **Notifications**: per-event email/WhatsApp switches, reminder channels, owner email, WhatsApp template names, Google review link.
- **AI assistant**: model (approved registry), instructions, business facts, limits, on/off, WhatsApp auto-reply master switch, live playground.
- **Integrations**: Stripe, Resend, Meta, AI Gateway credentials, stored encrypted (needs `ENCRYPTION_MASTER_KEY`), masked after saving, read-only **Test connection**.
`/{lang}/admin/catalogue`: products, sizes and prices, flavours, notice, deposit, capacity, photos, categories.
Environment only (bootstrap): `APP_MODE`, `LIVE_SENDS_ENABLED`, `SESSION_SECRET`, `CRON_SECRET`, `ENCRYPTION_MASTER_KEY`, Supabase keys.

## Providers — mock vs live

| Provider | Mock (default) | Live requirements | Tested live? |
|---|---|---|---|
| Stripe Checkout | `/checkout/mock` signed session, simulates webhook | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, webhook → `/api/webhooks/stripe` (`checkout.session.completed`) | **No** |
| Resend email | written to the Outbox | `RESEND_API_KEY`, `EMAIL_FROM` on a verified domain | **No** |
| WhatsApp (Meta Cloud API v26) | mock provider writes to the outbox; webhook signature, dedupe, takeover tested | `META_ACCESS_TOKEN`, `META_PHONE_NUMBER_ID`, `META_APP_SECRET`, `META_VERIFY_TOKEN`, webhook → `/api/webhooks/meta`, coexistence onboarding, approved templates, Marketing Messages API onboarding for campaigns | **No** |
| AI assistant (AI SDK + Vercel AI Gateway) | `mock/assistant` model (AI SDK mock) | `AI_GATEWAY_API_KEY`, model chosen in Settings | **No** |

Live sends require **both** `APP_MODE=live` and `LIVE_SENDS_ENABLED=true`. Test each provider in its test mode first.

## Deploy (Vercel)

Step-by-step guide, environment variable list and the `SITE_OPEN` opening switch: `docs/DEPLOY-VERCEL.md`.

1. Import the repository in Vercel; set every variable from `.env.example` (Production and Preview separately; Preview must point to the test Supabase project). Production domain (owner decision 2026-12-21): **rosycake.com** — set `APP_URL=https://www.rosycake.com` in Production. It drives canonical links, hreflang, `sitemap.xml`, `robots.txt`, link previews, structured data, `/llms.txt` and links in emails and WhatsApp. Development keeps `http://localhost:3000`.
2. `vercel.json` schedules `/api/cron/reminders` daily at 15:00 UTC (08:00/09:00 Calgary) and `/api/cron/campaigns` daily at 16:30 UTC. Vercel sends `Authorization: Bearer $CRON_SECRET`.
3. Rollback: Vercel → Deployments → previous deployment → **Promote to Production**. Database changes are forward-only migrations; take a Supabase backup before applying one.

## Layout

```
app/[lang]/(public) storefront (Commerce patterns): home, menu, product, cart checkout, custom request, tracking, mock checkout, policies
app/[lang]/auth     with-supabase starter auth pages (login, password reset, confirm) + demo login fallback
lib/i18n            English/French: config, dictionaries, formatting, content overlays, outbound messages
app/[lang]/admin    shadcn dashboard: overview, orders, catalogue, conversations, contacts, campaigns, promotions, analytics, settings
app/api             requests upload, webhooks (stripe, meta), cron (reminders, campaigns), admin files + AI playground
app/media/[key]     public product photos
components/ui       shadcn/ui primitives        components/cart, components/product   Commerce-pattern pieces
lib/supabase        starter Supabase clients + proxy session refresh
lib/domain          pure rules: money, dates, statuses, payments, promotions, consent, reminders, uploads
lib/services        transactional use-cases over the store
lib/providers       payment / email / WhatsApp adapters with mock twins + read-only health checks
lib/ai              AI SDK assistant: model registry, providers, tools, prompts, mock model
lib/storage         Supabase Storage (live) / local files (mock)
lib/db              mock store (serialised transactions) — Supabase adapter pending
supabase/           migrations (schema, RLS, RPCs, buckets) and fictional seed
fixtures/ tests/    fictional demo data · vitest
```
