# Implementation plan and acceptance
## 0. Bootstrap
Create repo, pinned dependencies, env example without secrets, local Supabase setup, migration and seed scripts, CI checks, mock provider mode. Verify fresh install and build.
## 1. Public storefront
Build responsive home/catalogue/detail/request/checkout/tracking and editable content. Seed sample products: vanilla celebration cake CAD85, wedding cake quote-only, cupcakes CAD36/dozen, catering quote-only. Mock photos clearly marked. Acceptance: guest can submit description without image, or multiple images; invalid dates/variants rejected server-side; no fabricated reviews.
## 2. Admin and domain
Auth/RLS, catalogue, contact import/export, calendar/capacity, quotes and order transitions, settings. Acceptance: unauthorized access denied; duplicate contact import preview; concurrent last-slot requests cannot both reserve; expired quote rejected; owner can change lead times without deployment.
## 3. Payments/PDF
Stripe test/mock adapter, manual Interac/cash, deposit/balance, refunds, pdf-lib, reminder queue. Acceptance: CAD300/40% fixture yields 120/180; duplicate webhook applies once; partial payment correct; paid order suppresses reminders; invoice opens and totals match; no real charge.
## 4. WhatsApp and AI
Meta adapter, signed webhooks, private media, conversation state, AI tools, configurable provider/model, human takeover. Acceptance: inbound photo attached; duplicate webhook no duplicate reply; manual echo pauses; ambiguous origin fails closed; global off prevents sends; no unsupported price/allergy claims. Mock tests first; live coexistence test is separate gate.
## 5. Promotions/communications
Discount rules, consent ledger, segments, email/WhatsApp campaigns, test preview and queue, delivery statuses. Acceptance: expired discount rejected, usage cap atomic, opted-out contact never sent even after audience snapshot, duplicate job does not resend, STOP suppresses channel, marketing never uses utility template.
## 6. Hardening
Mobile/desktop browser tests, accessibility, performance, security, backup/restore, audit logs, cost limits, cron authentication, retention. Test provider outages, invalid signatures, malicious uploads, prompt injection, race conditions, secret rotation. Run lint/typecheck/test/build; report actual results.
## 7. Live onboarding (not required for mock demo)
Replace branding and catalogue; verify food licensing, tax, CASL/privacy, policies. Configure Supabase/Vercel, Stripe test then live, Resend verified domain, Meta number/coexistence/templates/webhooks, AI credentials. Confirm owner can reply manually and pause AI; verify payment/reminder and unsubscribe flows with controlled recipients. Enable live only after owner approval. Record blockers and rollback plan.

---
# Progress log (keep current — read at the start of every session)

Legend: ✅ done and tested · 🟡 partial · ⬜ not started · ⛔ blocked on owner/external

## Status by phase (2026-12-20)
- **0. Bootstrap** ✅ Next.js 16.5.3 / React 19.3 / Tailwind 4.3 / TypeScript 5.9, pinned versions, `.env.example`, mock mode, Supabase migration + seed SQL, `npm run check` (lint + typecheck + test + build). ⬜ CI workflow file. Local Supabase dropped (decision below).
- **1. Public storefront** ✅ home, menu, product detail with server-validated order form, custom/catering request (description alone or up to 6 photos with preview/remove; MIME + magic-byte check), tokenized tracking, quote acceptance, mock card checkout, Interac instructions, policies, JSON-LD. Placeholder art clearly labelled "Illustration · photo to come". 🟡 editable page content limited to hero + policies (data model ready).
- **2. Admin & domain** 🟡 overview (today/7 days, pending quotes, outstanding, verified revenue), orders list + search/filter + 14-day calendar, order detail (versioned quotes, audited status transitions/overrides, manual order entry), catalogue edit (prices, lead times, publish), settings (business, capacity, tax, deposit, delivery, blocked dates, brand colours, AI model registry), contacts (consent view, CSV export, import **preview**). Concurrency-safe capacity holds and expired-quote rejection tested. ⬜ Supabase Auth/RLS wiring (mock signed-cookie login for now), ⬜ import commit, tags/segments, ⬜ product photo upload.
- **3. Payments/PDF** ✅ mock Stripe adapter + real Stripe adapter code, idempotent webhook application, Interac/cash recording, partial payments, refunds, deposit → confirmed, pdf-lib invoice/receipt with unique numbers and immutable snapshot, reminder planning (7/3/1) + cron with leases, retries, suppression. ⛔ Stripe live/test not exercised (no account connected).
- **4. WhatsApp & AI** 🟡 provider interface, Meta signature verification, webhook challenge, payload normalization incl. echoes, dedupe; AI model registry. ⬜ conversation state, assistant tools, human takeover, media download.
- **5. Promotions/communications** 🟡 promo evaluation + atomic usage cap at checkout, consent ledger + STOP detection, outbox. ⬜ promotion editor, segments, campaigns.
- **6. Hardening** 🟡 security headers, rate limits (in-memory), private media route, AES-256-GCM credential encryption helper, browser smoke test. ⬜ full a11y audit, Postgres-backed rate limits, backup/restore drill, cost limits.
- **7. Live onboarding** ⛔ owner inputs required (see blockers).

## Verified results (2026-12-20, cloud workspace, Node 22.23)
- `npm run lint` → 0 problems · `npm run typecheck` → OK · `npm test` → 34/34 passed · `npm run build` → OK (25 routes).
- `npm run e2e` (Chrome, 390px) → PASS: no horizontal overflow on key pages, guest order → mock pay → Confirmed, description-only request, admin redirect + login, no console errors.
- Fixtures covered by tests: CAD300 / 40% → 120 / 180; duplicate webhook applied once; partial payments + refund; paid order suppresses reminders; duplicate job does not resend; invoice PDF opens and totals match; concurrent last-slot reservation; expired/superseded quote; expired promo + atomic cap; lead time change without deploy; upload spoofing rejected; Meta signature + echo parsing; secret encryption tamper detection.
- **Not tested against any live provider** (Stripe, Resend, Meta, Supabase, AI).

## Decisions
- 2026-12-20 — **Hosted Supabase online only** (owner decision): no local Postgres/Supabase CLI stack. Migration applied via Supabase SQL Editor or `supabase db push` to a hosted *test* project first.
- 2026-12-20 — Code lives at the root of `E:\DS Projects\Rosy Cake Design'\App` next to these seven files.
- 2026-12-20 — Next.js Cache Components disabled (`cacheComponents: false`): most screens are per-request; simpler mental model.
- 2026-12-20 — Mock store (`lib/db/store.ts`, JSON file, serialized transactions) implements the same invariants as the SQL RPCs, so business flows run before Supabase is connected.
- 2026-12-20 — Brand from supplied logo: "Rosy Cake Design", Rosewood palette (see DESIGN.md). Fonts: Cormorant Garamond (display) + Figtree (text).
- 2026-12-20 — AI registry limited to `mock` and Anthropic models; other providers added only after verifying model IDs.

## Next steps (in order)
1. Supabase repository adapter (`lib/db/supabase.ts`) using the RPCs; Supabase Auth for `/admin` (invite-only) and Storage for media/invoices.
2. Owner creates hosted Supabase test project and applies the migration (README → "Hosted Supabase").
3. Encrypted credentials screen + "Test connection" for Stripe/Resend/Meta.
4. Phase 4 WhatsApp conversation flow; phase 5 campaigns; CI workflow.

## Blockers / owner inputs needed
- Hosted Supabase test project: Project URL, anon key, service-role key (put them in `.env.local`, never in chat).
- Real catalogue and prices, business address/hours, policies, photos.
- Tax treatment (GST), food-business licensing, CASL/privacy review.
- Stripe account (test mode first), Resend verified domain, Meta WhatsApp Business coexistence eligibility.

## Known limitations
- `.sync-rosy-src.tgz` at the folder root is a leftover transfer file — safe to delete.
- Rate limiting is per-instance memory; mock store is single-process and not for Vercel production.
- Global npm `legacy-peer-deps=true` on the owner's PC skips vite; install with `npm install --legacy-peer-deps=false`.
