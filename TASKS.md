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
## 8. English / French (approved 2026-12-20, implemented 2026-12-20)
No i18n library (owner choice): typed `en`/`fr` dictionaries, `/en` `/fr` sub-paths with cookie + `Accept-Language` redirect, `Intl` `en-CA`/`fr-CA`, header and admin switcher. Bilingual owner-editable content (`_fr` fields), `contacts.preferred_locale`, emails, PDFs, WhatsApp templates per language, AI replies in the customer's language. Acceptance: every page and document renders in both languages with no missing keys (type-checked); switching language keeps the cart and page; a French customer receives French reminders, PDFs and template messages; French text fits at 390px.
## 7. Live onboarding (not required for mock demo)
Replace branding and catalogue; verify food licensing, tax, CASL/privacy, policies. Configure Supabase/Vercel, Stripe test then live, Resend verified domain, Meta number/coexistence/templates/webhooks, AI credentials. Confirm owner can reply manually and pause AI; verify payment/reminder and unsubscribe flows with controlled recipients. Enable live only after owner approval. Record blockers and rollback plan.

---
# Progress log (keep current — read at the start of every session)

Legend: ✅ done and tested · 🧪 implemented, mock-tested only · 🟡 partial · ⬜ not started · ⛔ blocked on owner/external

## Audit 2026-12-20 (owner-mandated)
**Deviation found:** the first implementation started from a blank `create-next-app` scaffold instead of the approved foundations, disabled Cache Components on its own, and hand-built the admin and AI layers. All three were unauthorized.
**Correction:** Git checkpoint on the owner's PC (`acc8d52`, tag `checkpoint-pre-migration-2026-12-20`), then the app was rebuilt on the official with-supabase starter with Commerce, shadcn/ui and AI Chatbot patterns; the domain/service layer and tests were ported and extended. Full report: `docs/AUDIT-2026-12-20.md`.

## Upstream sources (verified 2026-12-20)
| Source | Repo / path | Commit | Licence | Used for |
|---|---|---|---|---|
| with-supabase starter | vercel/next.js `examples/with-supabase` | b1679ee0ad739f501a3624fdbfa9fe0a5a7c7b9d (2026-12-19) | MIT | foundation: Supabase SSR clients, proxy, auth pages, config |
| Next.js Commerce | vercel/commerce | f7521d57d29f0eb3d23c1399cf9bb299d61fcd21 (2026-10-19) | MIT | cart context/actions, variant selector, gallery, price, navbar, search/collections, SEO |
| shadcn/ui | shadcn-ui/ui `apps/v4/registry/new-york-v4` | b37b8de86abf8da35698ac8a0249118959330ed6 (2026-12-18) | MIT | UI primitives, sidebar block, toasts |
| AI Chatbot | vercel/ai-chatbot | a8989b522fa3672a2ae52f053105e40993b36ca1 (2026-11-03) | Apache-2.0 | model registry, providers, tools, chat route + useChat (notice kept in adapted files) |
Installed versions are pinned in package.json (Next 16.5.3, React 19.3.1, @supabase/ssr 0.12.7, ai 7.1.15, @ai-sdk/react 4.0.211, Tailwind 4.3.5, zod 4.6.7, pdf-lib 1.17.1, stripe 23.4.0, resend 6.50.0).

## Status by phase (2026-12-20, after audit)
- **0. Bootstrap** ✅ starter foundation, pinned deps, `.env.example` (starter env names), mock mode, `npm run check`. ⬜ CI workflow file.
- **1. Storefront** 🧪 home, category index, menu with category filter + search, product page (URL variant selector, gallery, add to cart, JSON-LD), cart sheet, checkout from server cart, custom/catering request with up to 6 optional photos, tracking with quote acceptance, payments list and document downloads, mock card checkout, policies, sitemap/robots.
- **2. Admin & domain** 🧪 shadcn sidebar dashboard: overview, orders + 14-day capacity strip + manual entry, order detail (quotes, transitions, cancel dialog, payments, refunds dialog, documents), catalogue (products, sizes, photos upload, categories CRUD), contacts (search, tags, import preview → commit), conversations (takeover/resume, reply), campaigns (draft, test, confirm count, queue), promotions (create, pause), analytics, settings tabs (business, orders & payments, brand, notifications, AI + playground, integrations with encrypted credentials + read-only Test connection). Supabase Auth wired from the starter; ⛔ not exercised against a real project.
- **3. Payments/PDF** 🧪 Stripe adapter + signed idempotent webhook, Interac/cash with explicit verification, partial payments, refunds, quotation/invoice/receipt/final invoice PDFs (pdf-lib, logo, frozen snapshots, WinAnsi-safe text), reminders email + WhatsApp template, crons with bearer secret.
- **4. WhatsApp & AI** 🧪 Meta adapter (text, templates, marketing messages, media, download, health), signed webhook with `after()` processing, statuses, conversation state, owner-echo takeover, escalation, kill switch, daily cap, AI SDK assistant with contact-bound tools, AI Gateway provider abstraction, playground. ⛔ coexistence/echo test on a real number.
- **5. Promotions/communications** 🧪 promotion editor, consent ledger, segments by tag, email/WhatsApp campaigns with per-recipient consent re-check, campaign cron.
- **6. Hardening** 🟡 security headers, rate limits (in-memory), function privilege lock-down in SQL, CSV-injection-safe export, private media CSP, browser smoke at 390/1366. ⬜ full a11y audit, persistent rate limits, backup/restore drill.
- **7. Live onboarding** ⛔ owner inputs required.
- **8. English/French** 🧪 implemented in mock mode (no library, Next.js guide): `/en` + `/fr` sub-path routing with `lang()` root param, proxy redirect by cookie/`Accept-Language`, header + admin switcher keeping page and query, typed storefront + admin dictionaries, French overlays for products/sizes/categories/settings/campaigns with English fallback, customer language on contacts (checkout, request, import column, WhatsApp detection) and orders, reminders/campaigns/owner templates/PDFs/Stripe Checkout/assistant in the customer's language, STOP/ARRÊT, sitemap alternates, additive migration `20261220150000_i18n.sql`. French demo menu and policies. ⛔ owner review of French wording; Meta templates approved in `fr`; migration not applied.

## Verified results (2026-12-20, owner PC, Node 24.12, after adopting theme v4)
- `npx tsc --noEmit` → OK · `npx eslint .` → 0 problems · `npx vitest run` → 87/87 on 3 consecutive runs (one earlier run had 1 failure that did not reproduce; flaky, not yet investigated) · `next build` → OK.
- 390px: no horizontal overflow on 12 storefront pages (EN/FR) and 4 French admin pages (DOM measurement, no screenshots); 0 console errors. `npm run e2e` not run this session (owner asked for no screenshots).

## Verified results (2026-12-20, cloud workspace, Node 22.23, after phase 8 English/French)
- `npx eslint .` → 0 problems · `npx tsc --noEmit` → OK · `npx vitest run` → **87/87 passed** (9 files; new `i18n.test.ts`: dictionary key/placeholder parity, locale routing, Accept-Language, error translation, content fallback, French demo menu, money format, saved customer language, import column, French reminder email, campaign per-language send, assistant language rule, WhatsApp detection without flipping, French PDF) · `next build` → OK (each page prerendered for `en` and `fr`).
- `npm run e2e` (Chrome, 390px + 1366px) → PASS: `/menu` → `/en/menu`, French browser → `/fr` with `lang="fr-CA"`, no overflow on 5 storefront pages in both languages and 8 admin pages (EN + FR), French product page, switcher keeps page + query, full mock purchase, request, admin login, no console errors.

## Verified results (2026-12-20, cloud workspace, Node 22.23, after audit)
- `npx eslint .` → 0 problems · `npx tsc --noEmit` → OK · `npx vitest run` → **70/70 passed** (8 files: domain, services, auth, conversations, ai, commerce, documents, routes) · `next build` → OK (37 routes, Cache Components + partial prerendering).
- `npm run e2e` against `next start` (Chrome, 390px + 1366px) → PASS: no horizontal overflow on storefront and admin pages, variant in URL → add to cart → checkout → mock card payment → Confirmed, description-only request, `/admin` redirects to `/auth/login`, demo login, no console errors.
- **Not tested against any live provider** (Supabase, Stripe, Resend, Meta, AI Gateway). Supabase Auth path compiles and is unit-checked for configuration only.

## Decisions
- 2026-12-21 — **WhatsApp coexistence through the owner's existing Meta Tech Provider app** (owner: "i am a meta tech provider", then "ok, lets go" after the risks were explained: shared app with another SaaS, shared App Secret, shared onboarding quota, app name in Meta's popup). Meta Embedded Signup + WhatsApp Business app onboarding; direct Cloud API kept; 360dialog considered (owner first chose "Through a Meta partner") and dropped before any code. Empty branch `feat/whatsapp-360dialog` left as it is.
- 2026-12-21 — **Demo data stays until launch** (owner: "we shall use [fake data] until launch, we shall clear all"): the demo catalogue, settings, templates and test orders remain in the live database (DEMO banner on) for testing; all test data listed in the Progress log is removed just before opening, with the owner's approval, and the real catalogue is entered then.
- 2026-12-20 — **Hosted Supabase online only** (owner): no local Postgres/Supabase CLI stack.
- 2026-12-20 — Code lives at the root of `E:\DS Projects\Rosy Cake Design'\App` next to these seven files.
- 2026-12-20 — **Mandatory foundations** (owner): with-supabase starter + Commerce + shadcn/ui + AI Chatbot patterns; no Shopify; no merging of whole apps.
- 2026-12-20 — **Tailwind 4** for the starter (owner chose upgrade over keeping Tailwind 3).
- 2026-12-20 — **Cache Components on** (starter default); the earlier `false` was reverted as unauthorized.
- 2026-12-20 — **English + French** required everywhere (owner); **no i18n library**, Next.js dictionary pattern (owner chose on the decision card).
- 2026-12-20 — EN/FR uses **sub-path URLs** (`/en`, `/fr`) as in the Next.js guide instead of a cookie only: static prerendering per language and separate URLs for search engines. Meta template language codes `en` and `fr`. Demo databases get the seed's French text added (never overwritten).
- 2026-12-20 — Owner access is invite-only: starter sign-up pages removed; owners are added in Supabase Auth + `admin_profiles`.
- 2026-12-20 — AI models via the **Vercel AI Gateway** (part of the AI SDK, no extra provider package); registry: mock, Claude Haiku 5.5, Claude Sonnet 5.5 (IDs to re-verify before live).
- 2026-12-20 — Analytics bars are plain CSS (no chart library added).
- 2026-12-20 — ESLint config switched to eslint-config-next 16 native flat format (starter's FlatCompat crashes with v16); `@eslint/eslintrc` removed.
- 2026-12-20 — Mock store (`lib/db/store.ts`) implements the same invariants as the SQL RPCs.
- 2026-12-20 — Brand from supplied logo (see DESIGN.md). Fonts: Cormorant Garamond + Figtree. Superseded the same day by theme v4.
- 2026-12-20 — **Owner chose theme v4 "bonbon"** (Fredoka + Nunito, candy palette) after comparing 4 versions (local tags theme-v1…theme-v4). Logo artwork unchanged.
- 2026-12-20 — French term for pickup = « Retrait » (verb « récupérer »), never « cueillette » (owner).
- 2026-12-20 — Contact phone and WhatsApp number are separate (contacts.whatsapp_e164, additive migration 20261220160000 written, not applied); all WhatsApp sends use the WhatsApp number; phones validated to E.164 server-side; separate WhatsApp Business number in Business settings (owner request).
- 2026-12-21 — Phone fields are Canadian only: fixed +1 prefix, digits only, server validation of Canadian numbers (owner, browser QA).
- 2026-12-21 — French pricing label « Sur commande » replaces « Sur soumission » (owner).
- 2026-12-21 — The quote document is « devis » in French everywhere (site, tracking, PDFs, admin, messages), replacing « soumission » (owner decision card).
- 2026-12-21 — Supabase connection follows docs/SUPABASE-ADAPTER-PLAN.md: repositories per business area with targeted queries and transactional SQL functions (method B). The owner asked Claude to decide; chosen for maintainability (the standard approach) over a faster whole-state snapshot adapter. Migrations applied with the Supabase CLI after the owner's go-ahead.
- 2026-12-20 — WhatsApp templates are stored records with Meta submission and status check (owner click only, audited, mock-simulated); campaigns pick an approved MARKETING template from a list; tags chosen from existing contact tags (owner request). Meta template API not tested against Meta.
- 2026-12-20 — Admin lists use a server-side data table (URL params, no table library; @tanstack/react-table not added): contacts, orders, catalogue, campaigns and promotions done (`lib/services/admin-lists.ts`, owner decision 16:19).
- 2026-12-20 — Stock photos as decorative section backgrounds (owner request): 5 Unsplash-licensed photos, credits in public/images/stock/CREDITS.md; replace with the owner's own photos before launch (Blocker list).
- 2026-12-20 — Admin create/edit forms open in modals (Dialog for short forms, right Sheet for product, campaign and contact import); WhatsApp template names move from Settings → Notifications to a dedicated Admin → WhatsApp templates page (single source `settings.whatsappTemplates`) (owner request).

## Next steps (in order)
1. Owner review of this audit; sync verified on the PC (`npm install --legacy-peer-deps=false`, `npm run check`).
2. Owner review of the French wording (storefront, admin, PDFs, reminder texts, demo menu and policies).
3. Supabase repository adapter (`lib/db/supabase.ts`) using the RPCs; apply both migrations to a hosted **test** project (owner action).
4. Provider test-mode onboarding (Stripe test, Resend domain, Meta test number + coexistence echo test, AI Gateway key).
5. CI workflow; persistent rate limiting.

## Pre-launch checklist (owner and legal items; not legal or tax advice)
Status: ⬜ to do · 🟡 in progress · ✅ done. Items marked **owner** or **legal** need the owner or a professional; the app cannot settle them.

**Legal and compliance (owner / legal)**
- ⬜ Privacy policy (EN+FR) published on the site: what is collected (contact details, order and WhatsApp messages, optional photos), why, retention, who processes it (Supabase, Stripe, Resend, Meta, AI Gateway), how to ask for access or deletion. To be reviewed by the owner with a professional.
- ⬜ CASL review of marketing: express consent wording on forms (unticked boxes already in place), sender identification and contact details in every marketing message, unsubscribe honoured within 10 business days (the app applies STOP/ARRÊT and email unsubscribe at once), consent records kept (consent events with source, evidence and date are stored). Owner to confirm with a professional.
- ⬜ Food business: Alberta Health Services food handling permit and any City of Calgary business licence for a home or commercial bakery; food safety training; allergen statement wording (the site never promises allergen-free products). Owner to confirm with AHS and the City.
- ⬜ Insurance (product and general liability) if applicable. **Owner**.
- ⬜ Tax treatment confirmed by an accountant: GST 5% is a placeholder (`taxValidated` false until confirmed); GST registration number to print on invoices once registered. **Owner / accountant**.

**Real content (owner)**
- ⬜ Own cake photos replacing the labelled product illustrations and the stock section backgrounds (`lib/stock-images.ts`).
- ⬜ Menu, sizes, prices, lead times, deposit rules; categories; EN and FR text for each.
- ⬜ Business details: address, service area, opening hours, policies (EN+FR), site phone and WhatsApp Business number (Canadian), contact email, Interac email.

**Services (test mode first, then live; owner provides access, never in chat)**
- 🧪 2026-12-21 « Pay now » in payment reminders (owner question): signed link `/{lang}/pay/<order.exp.sig>` (30 days, no amount in it) opens a fresh checkout for exactly what is due, or « nothing due » / expired / invalid pages; email reminders include it (Interac sentence only when an Interac email is set); the WhatsApp payment reminder template gets a URL button « Pay now / Payer maintenant » → `{APP_URL}/{lang}/pay/{{1}}`. ⬜ Re-submit the payment reminder template to Meta once APP_URL is https://rosycake.com (Meta fixes the button domain at review).
- 🧪 2026-12-21 Admin forms: a refused save comes back with what was typed, the message under the field concerned (aria-invalid, focused, cleared on edit) — from zod paths or a service's field hint. Manual orders: pickup or delivery with the checkout rules (delivery on, address required); the quote dialog pre-fills a « Delivery » line with the Settings fee (editable, nothing added silently). Checked in the browser in demo mode (manual order, promotion).
- 🧪 2026-12-21 Vercel launch prepared (no account, deploy or DNS by Claude): `docs/DEPLOY-VERCEL.md` (env names, owner steps, post-deploy settings), Node `24.x`, crons already in `vercel.json`, opening switch `SITE_OPEN` (live site closed by default: noindex, « Bientôt » banner, orders/requests refused; admin unaffected).
- 🧪 2026-12-21 Stripe: admin refunds of card payments go to Stripe first (idempotency key, never above what was paid; ledger written only after success); webhook handles `charge.refunded` (refunds made in Stripe, once per refund id) and `charge.dispute.created/closed` (order flagged « disputed » + reconciliation, owner emailed); Stripe test keys usable in live mode before real sends are on. Stripe plugin installed on the owner's PC; the planner needs the owner's Stripe sign-in in a new Claude Code session. ⬜ Ask the accountant whether GST applies to every product (some bakery goods may be zero-rated) before deciding on per-product tax.
- 🧪 2026-12-21 Live Stripe TEST payment on www.rosycake.com: RCD-1004 deposit 35.70 paid with the 4242 test card by the owner → webhook 200, order confirmed, payment recorded once. Refund bug found: the confirmation dialog stayed open with no feedback, the owner clicked 7 times → **7 test refunds of 5.00** (7 distinct Stripe refund ids, 7 ledger rows, no webhook duplicates; left as they are). Fixed (branch fix/refund-dialog): dialog closes on success with a toast, confirm button disabled while pending, one idempotency key per dialog opening (same dialog = same Stripe refund, recorded once). Fix deployed (cb16f5f) and retested by the owner: one 0.50 refund → exactly one ledger row and one Stripe refund id, webhook added no duplicate. **Test data to clean before launch:** RCD-1004 (Stripe test payment 35.70, 8 test refunds totalling 35.50) and the matching Stripe test-mode objects.
- 🟡 Domain **rosycake.com**: canonical address **https://www.rosycake.com** (rosycake.com redirects to www). ✅ 2026-12-21 deployed to Vercel production by CLI with the owner's approval (APP_MODE=live, SITE_OPEN=false, APP_URL=https://www.rosycake.com added in Production); verified online: closed banner, robots Disallow, noindex, canonical/hreflang/sitemap/og:image/llms.txt on www.rosycake.com, admin login page, requests refused (403), no server errors. ⬜ Supabase Auth Site URL + redirect URLs (`https://www.rosycake.com/**`), ⬜ Vercel GitHub app access to the private repo (auto-deploys), ⬜ Stripe/Meta webhooks, ⬜ Resend sending domain.
- 🟡 Supabase: project « Rosy Cake Design » in `.env.local`; repository adapter written (branch `feat/supabase-adapter`); ✅ 2026-12-21 the 9 migrations applied with the owner's approval (decision card « Yes, apply them »), `supabase migration list --remote` shows all 9 local = remote, no seed loaded. ✅ 2026-12-21 three admin accounts created at the owner's request (feussilassi@gmail.com, hello@rosycake.com, roseed237@gmail.com), each with an `admin_profiles` row (role owner); created with `generateLink` so **no email was sent** (the site is not deployed and Supabase's built-in mail only reaches project team members); ⬜ each admin sets a password (Auth URL configuration + email templates using `/auth/confirm?token_hash=…`, and Resend SMTP, or a one-time link opened on the owner's PC); ⬜ rename the two public env vars; 🟡 2026-12-21 live QA started (owner decision card « Load the demo catalogue for now »): `APP_MODE=live`, `LIVE_SENDS_ENABLED=false`; demo products (5), settings (`isDemoData` true) and counters inserted (the 5 categories from `align_v2` kept as they were, English only); storefront order RCD-1003 placed in the browser; payment, invoice INV-2026-0001 + PDF, invoice immutability, status change, refund, concurrent payment, inbound WhatsApp + owner reply, settings save and both cron jobs all OK against the real database (mock senders). **Test data to clean before launch:** demo products/settings, orders RCD-1003 and RCD-1004 and their rows, contacts qa-live@example.com and +15875550142 with their conversation, related audit rows. ✅ migration `20261221140000_fix_template_name_check.sql` (Postgres rejects `{1,512}` in the template-name check) applied 2026-12-21 with the owner's approval (decision card « Yes, apply the fix »); migration list 10/10; demo WhatsApp templates (6 rows, names `*_demo`) inserted and one saved through the app's own service. Add them to the test data to clean. ⬜ admin UI in live mode checked by the owner (Claude has no admin login). 🧪 2026-12-21 Admins page (`/admin/admins`, owner request): list, invite (no email while sends are off), deactivate, reactivate, remove, new link; feussilassi@gmail.com is the protected owner (server rules + database triggers, plus « last active admin » guard), every change audited. Migration `20261221150000_admin_management.sql` applied 2026-12-21 with the owner's approval (decision card « Yes, apply it »); migration list 11/11; the 3 admin rows are intact (all active), feussilassi@gmail.com is marked protected; the page is editable. 🧪 2026-12-21 Owner's own WhatsApp MARKETING templates (owner request): « New marketing template » (starts from a reusable promo-code example), edit, submit, check, delete when no campaign uses it; campaigns fill {{2}}… per campaign ({{1}} = first name); opt-out keywords STOP/ARRÊT/arret/désabonner (accents, case, end punctuation ignored). Migration `20261221160000_custom_whatsapp_templates.sql` applied 2026-12-21 with the owner's approval (decision card « Yes, apply it »); migration list 12/12; app templates intact; one test template `qa_test_promo_code` created live through the app code (draft, never submitted) — add it to the test data to clean. ✅ 2026-12-21 the 3 final EN/FR texts saved after the owner's « lets continue » (rosy_payment_reminder with Pay now button, rosy_order_update, rosy_offers): live database (drafts, not submitted to Meta) and the built-in suggestions. ⬜ The guard was not exercised against the live database (a test that tries to delete/deactivate the protected row was refused by the safety check on this PC); covered by the unit tests of the same rules.
- ⬜ Stripe: test keys and webhook, then live keys.
- ⬜ Resend: verified sending domain.
- ⬜ Meta WhatsApp: Business number (coexistence eligibility), WABA ID, access token; submit the 3 templates in EN and FR from Admin → WhatsApp templates and get them approved; Marketing Messages API onboarding (Cloud API marketing sends end 2027-10-13).
- ⬜ Vercel AI Gateway key for the assistant; review its instructions in Admin → Settings → Assistant.

**Go-live (owner approval for each step)**
- ⬜ Domain name and Vercel deployment (production environment variables set in Vercel, never in the repo).
- ⬜ Backup and restore drill on the Supabase test project (export, restore, check orders and invoices).
- ⬜ Final browser QA on the live test deployment (EN/FR, phone and desktop), real test order with Stripe test card, reminder and WhatsApp template sends to the owner's own number.
- ⬜ Switch `APP_MODE=live` and `LIVE_SENDS_ENABLED=true` only after all of the above.

## Blockers / owner inputs needed
- Every unchecked **owner** / **legal** item in the pre-launch checklist above. Nothing blocks continued work in demo mode.

## Open decisions
- None pending. (Translation approach decided 2026-12-20.)

## Known limitations
- Supabase data adapter written on branch `feat/supabase-adapter` (all areas; tested on the demo store and an in-memory fake client, **not yet against Supabase**). Migrations applied to the project on 2026-12-21; the app still runs `APP_MODE=mock` until the owner account is invited and live QA is done.
- Rate limiting is per-instance memory; mock store is single-process and not for Vercel production.
- Files from the pre-audit scaffold that no longer exist in the new tree (e.g. `components/SiteChrome.tsx`, `app/admin/login`, `app/admin/(secure)`) need deleting in the App folder; listed in the audit report.
- `.sync-rosy-src.tgz` at the folder root is a leftover transfer file — safe to delete.
- 🧪 2026-12-22 WhatsApp coexistence (branch `feat/whatsapp-coexistence`, not merged, not pushed, not deployed): Admin → Integrations « Connect WhatsApp » (Meta JS SDK on that page only, Embedded Signup v4 with `whatsapp_business_app_onboarding`), server code exchange, encrypted business token, WABA subscription with webhook override to `/api/webhooks/meta`, no number registration, contact + history sync within 24 h with a retry button; webhook imports history and contacts idempotently and maps phone echoes to the right customer (bug fixed: echoes used the business number as the customer) and pauses the assistant. Evidence: 207/207 vitest (11 new in `tests/whatsapp-coexistence.test.ts`, Meta calls stubbed), tsc, eslint, next build. ⬜ Not tested against Meta: no real signup session yet; owner must add the Meta app settings listed in docs/WHATSAPP-COEXISTENCE.md, save META_APP_ID / META_ES_CONFIG_ID / META_APP_SECRET, then connect on the live site after deploy.
