# Supabase adapter plan (2026-12-21)

Status: plan only. Nothing has been applied to the hosted project and no code is wired yet.
The owner chose one hosted Supabase project for now; it is treated as the future production
database: no destructive operations, migrations only with explicit owner approval.

## Where we are
- **Connectivity (read-only check, 2026-12-21):** the project answers (`/auth/v1/health` → 200).
  Tables `business_settings`, `orders`, `contacts` → 404 `PGRST205`: the schema is empty, no migration applied.
- **Environment names:** `.env.local` holds the values as `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`
  and `SUPABASE_SECRET_KEY`. The app (with-supabase starter) reads `NEXT_PUBLIC_SUPABASE_URL` and
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. **Keep it that way until the adapter and migrations are
  ready:** as soon as the two `NEXT_PUBLIC_…` names are filled, admin login switches to Supabase Auth
  (`hasEnvVars`), which would lock the owner out of the demo dashboard while the schema is empty.
- **Data layer today:** `lib/db/store.ts` keeps one in-memory `DbState` (persisted to
  `.data/mock-db.json`). Services take a `Store` and call `store.read(fn)` and `store.tx(fn)`; `tx`
  serialises mutations and commits a copy only if the function succeeds. About 50 `getStore()` call
  sites in 20 files (server actions, routes, services).
- **Schema:** 5 migrations, 38 tables, RLS deny-by-default with `is_admin()` (membership in
  `admin_profiles`), public read of published catalogue, RPCs `reserve_capacity`,
  `next_invoice_number`, `redeem_promotion`, `claim_reminder_jobs`, an invoice-immutability trigger,
  and three storage buckets (`order-media` private, `invoices` private, `product-media` public).

## Schema audit result (2026-12-21, milestone 1)
- **Ids are text**, not uuid: the app creates prefixed ids (`ord_…`, `con_…`) inside its services; the unapplied `init` and `align_v2` migrations were revised before the first apply (default `gen_random_uuid()::text`). `admin_profiles.user_id` stays uuid (Supabase Auth).
- Unused storage buckets removed from `init` (the app uses `private` and `catalogue`, created in `align_v2`).
- New additive `20261221100000_align_v3.sql`: `products.placeholder_tone`, `product_media.width/height`, `next_order_number()` (order numbers from the database sequence).
- Everything else in `DbState` already has a home: settings in `business_settings.data` (jsonb, singleton), French overlays in `fr` jsonb columns, contacts with `whatsapp_e164`, quotes/items/history/media as child tables, `whatsapp_templates`. The mock-only `outbox` (recorded fake sends) has no table on purpose.
- Supabase CLI 3.7.0 pinned as a dev dependency, `supabase/config.jsonc` from `supabase init`. It is used only to push migrations to the hosted project; the local stack is never started.

## Decision and progress
- 2026-12-21: method B chosen (repositories per business area; the owner asked Claude to decide, for maintainability). A whole-state snapshot adapter was considered and set aside.
- Layer: `lib/db/repos/types.ts` (interfaces), `mock.ts` (demo JSON store), `supabase.ts` (targeted selects + SQL functions), `index.ts` (`getRepos()` by `APP_MODE`, `pageRepos()` for pages). Business rules move into services that take a repository (`lib/services/catalogue.ts`).
- Contract tests: each repository suite is a function run against the demo store now and against Supabase once the schema exists (`RUN_SUPABASE_TESTS=1`).
- ✅ Catalogue (categories, products, sizes, photos): pages, admin and actions use the repository; SQL functions `save_product`, `save_category` (`20261221110000_catalogue_functions.sql`).
- ✅ Contacts (list, consent read, numbers, tags, import, export): repository + SQL function `save_contacts` (`20261221120000_contacts_functions.sql`). Creating contacts from orders and WhatsApp moves with those areas.
- ✅ Orders, payments, refunds, documents, reminders (🧪 against an in-memory fake client; not yet against Supabase): a **unit of work** (`lib/db/repos/unit-of-work.ts`) instead of one SQL function per operation, so the tested business rules are not duplicated in SQL:
  - `storeFor(scope)` loads only the rows an operation needs (the order and its lines, history, quotes, payments, refunds, documents, reminders; the customer and consent; the date's bookings; the promotion; the catalogue when pricing). Reads are paged (PostgREST returns at most 1000 rows) and long id lists are chunked.
  - The services run unchanged on those rows (`DataStore` interface: `read`, `tx`); the demo store implements the same interface.
  - `tx()` sends only the changed rows to **one** SQL function, `commit_changes` (`20261221130000_commit_changes.sql`), which writes them in one transaction and re-checks inside the database: order version (`updated_at` moves forward whenever the order or any of its rows changes → a stale write is refused and the operation is re-run on fresh data, up to 3 times), daily capacity per date (advisory lock per date, overrides respected), promotion limits (usage applied as increments), reminder claims (no double send), counters only forward, issued documents insert-only. Unique constraints (order and document numbers) also trigger a re-run.
  - Pages and actions switched: checkout, quote acceptance, payment (mock and Stripe webhook), custom/catering request API, tracking page and document download, admin orders list and detail, quote, payment, refund, documents, status changes, manual entry, invoice and media routes, reminders cron.
- ✅ WhatsApp, conversations, campaigns, promotions (🧪 fake client only), same unit of work:
  - Meta webhook: per inbound message, the sender (by number), their conversation with its messages, their orders, the event key (idempotency) and any message with the same WhatsApp id (echo check). Delivery statuses load only the messages and campaign recipients they name.
  - The assistant's tools load their own data per call (`LoadData`): catalogue, one date's bookings, the customer's own orders, and what a draft request needs. A tool still cannot reach another customer.
  - Campaign sending claims each recipient only if it is still queued; the database refuses a claim whose status moved (`expect_recipients`), so two batches never send the same person twice (tested).
  - A customer's language stays unknown (null) until they choose it or write clearly in one language (`preferred_locale` made nullable in `align_v3`; it was `not null default 'en'`, which would have stopped the assistant from learning it).
  - Pages: conversations list and detail, campaigns, promotions. The conversations list loads every message to show the last one; a lighter query can come later if volume grows.
- ✅ Settings, provider keys, WhatsApp templates, carts, dashboard, analytics (🧪 fake client only):
  - Provider selection is async (`getPaymentProvider()`, `getEmailProvider()`, `getWhatsAppProvider()`, `getWhatsAppTemplateManager()`, `credential()`, `providerModes()`): keys are read once per call from `encrypted_credentials` (still encrypted with `ENCRYPTION_MASTER_KEY`; tested that the table never holds the clear value), then env as before.
  - `readState()` now reads business settings only (typed so), and every admin page reads through `readAdminScope(scope, …)`. Nothing in the app reads the demo JSON store directly any more, except the demo reset (mock mode only).
  - Settings are one row (`business_settings.data`): the last save wins if two people save at the same moment (one owner today).
  - Consent events have no id in the app; their row id is now customer + channel + time + a counter, so two changes in the same millisecond are both kept (found by a flaky test run, fixed and tested).
- ✅ 2026-12-21 CLI dry-run (owner linked the project) listed 9 migrations; applied the same day after the owner's go-ahead (`supabase db push --remote`, no seed). `supabase migration list --remote`: 9/9 local = remote.
- ⬜ Owner invite + `admin_profiles` row · ⬜ rename env vars to the `NEXT_PUBLIC_` names · ⬜ live QA (`APP_MODE=live`, live sends off) and contract tests with `RUN_SUPABASE_TESTS=1`.

## Approach
1. **Schema audit first (no apply):** compare every `DbState` collection and field with the SQL
   (the SQL predates i18n, phone/WhatsApp and template work; several later fields live in the
   `business_settings.data` jsonb). Write one additive alignment migration (`…_align_v3.sql`) for any
   gap. Nothing is dropped or renamed.
2. **Repository interface per aggregate** (`lib/db/repo/*`): catalogue, carts, contacts and consent,
   orders (with items, quotes, history, reservations), payments/refunds/invoices, reminders,
   conversations/messages, campaigns, promotions, settings and credentials, audit, outbox.
   Two implementations: `mock` (wraps today's `Store`, so the demo keeps working) and `supabase`.
3. **Transactions and invariants stay in the database:** capacity holds, invoice numbering,
   promotion redemption limits and reminder job claims go through the existing RPCs (`rpc()`).
   Multi-row writes that must be atomic (place order = contact upsert + order + items + reservation
   + redemption + reminders) become one SQL function each (`place_order`, `accept_quote`,
   `record_payment`, `apply_webhook_payment`), called with the secret key from server code only.
4. **Services refactor:** services keep their rules and tests, but read and write through the
   repositories instead of mutating `DbState`. Done aggregate by aggregate; `getStore()` returns the
   mock or Supabase repositories by `APP_MODE`.
5. **Server-only secret key:** `createAdminClient()` (secret key) only in server actions, route
   handlers and cron; `import "server-only"` guards; the browser only ever sees the publishable key
   (Supabase Auth session cookies via `proxy.ts`). Credentials for providers stay encrypted in
   `encrypted_credentials` with `ENCRYPTION_MASTER_KEY`.
6. **RLS assumptions:** public pages read published catalogue rows with the publishable key;
   everything else is written by the server with the secret key (bypasses RLS by design) after
   `requireAdmin()` or customer token checks; admin pages may read with the owner session under
   `is_admin()`. Tests check that the publishable key cannot read orders, contacts or credentials.
7. **Owner auth (invite-only):** owner invited from the Supabase dashboard (Authentication → Users →
   Invite), then one row in `admin_profiles` (inserted with the owner's approval). Demo password
   login stays only for mock mode.
8. **Storage:** customer photos and invoices in private buckets, served by short-lived signed URLs
   from server routes (`/media/[key]`, invoice PDF route); product photos in the public bucket.
9. **Tests:** contract tests run the same service test suites against the mock repositories (always,
   in CI) and against Supabase (on demand, against the hosted project with a disposable schema prefix
   or after confirming with the owner), plus RLS tests with the publishable key.

## Effort (honest estimate)
| Step | Estimate |
|---|---|
| Schema audit + alignment migration | 0.5–1 day |
| Repository interface + mock implementation (demo unchanged) | 1 day |
| Supabase repositories + transactional SQL functions | 1.5–2 days |
| Services refactor aggregate by aggregate, all tests green | 1–1.5 days |
| Auth invite + admin profile, storage buckets, signed URLs | 0.5 day |
| Contract tests against Supabase, RLS tests, browser QA | 0.5–1 day |
| **Total** | **about 5–7 working days** |

## Applying migrations to the hosted project
| Option | What the owner does | Pros | Cons |
|---|---|---|---|
| 1. **SQL Editor** (Supabase dashboard) | Paste each file in order and run it; or approve me guiding step by step | No new tool; nothing to install; owner sees exactly what runs | Manual; order matters; no migration history table, so applied files are tracked in TASKS.md |
| 2. **Supabase CLI** `supabase db push` (via `npx supabase`, used only as a migration runner, no local database) | Approve the tool; provide a personal access token or the database password **in their own terminal**, never in chat; `supabase link` once | Records history in `supabase_migrations`; same files for a future production project; repeatable | New tool (needs approval); one-time linking |
| 3. Node script | — | — | Not possible with current dependencies: `@supabase/supabase-js` cannot run arbitrary SQL; it would need a new `pg` package (needs approval) |

**Recommendation:** option 1 (SQL Editor) for this project now: no new tool, fully visible to the
owner, and the files are additive. Before pasting, I finish the schema audit so the alignment
migration goes in the same session; afterwards I verify every table and policy with read-only REST
calls. If a second (production) project is added later, switch to option 2 for repeatability.

## Speed (2026-12-21, owner request « lazy loading »)
- `loading.tsx` skeletons for the storefront and the admin: shown at once on navigation while data loads.
- Settings read once per request (React `cache`).
- Public catalogue cached across requests (`'use cache'`, tag `catalogue`, refreshed by `updateTag` on every admin catalogue save and on the demo reset). Display only: cart, checkout and orders always re-read prices and availability from the database.
- The assistant test console (AI SDK chat client) is loaded only when shown (`next/dynamic`). Images: `next/image` is lazy by default; `priority` only on the hero, the custom-page header and the main product photo.
