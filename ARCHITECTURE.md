# Architecture
One Next.js App Router TypeScript repository on Vercel (commercially appropriate plan), Supabase Postgres/Auth/Storage, Tailwind and shadcn/ui for admin, bespoke public UI. The official Next.js with-supabase starter is the mandatory foundation; SQL migrations (no ORM). UI patterns reused from Next.js Commerce (storefront/cart), shadcn/ui (admin) and Vercel AI Chatbot (AI SDK). Vercel AI SDK for provider abstraction; direct Meta Cloud API HTTP adapter, Stripe SDK, Resend, pdf-lib, Vercel Cron. No extra infrastructure by default.
## Layout
`app/(public)`, `app/admin`, `app/api/webhooks/{meta,stripe,resend}`, `app/api/cron`, `lib/domain`, `lib/providers`, `lib/auth`, `lib/db`, `supabase/migrations`, `tests`, `fixtures`. Server components by default; route handlers/server actions validate inputs and authorize every mutation. Keep domain services independent of UI and providers.
## Data model
UUID primary keys; timestamps UTC; local dates interpreted in America/Edmonton. Money integer CAD cents; rates in basis points. Foreign keys, unique constraints and indexes on status, date, normalized phone and external IDs.
- business_settings, integration_settings (nonsecret), encrypted_credentials (server only), admin_profiles, audit_events.
- categories (owner-editable, service standard/custom/catering), products, variants, product_media, carts, cart_lines, service_options, availability_rules, capacity_slots, blocked_dates.
- contacts, contact_tags, consent_events (channel, status, source, timestamp, evidence), suppressions.
- orders (source, contact, fulfillment, requested date, status, currency, immutable price snapshot), order_items, order_media, quotes (version, expiry, totals, acceptance), reservations (expiry, slot, quantity).
- payments (amount, method, state, external ID, verified_at), refunds, invoices (kind quote/invoice/receipt/final_invoice, unique number, immutable snapshot, payment/quote reference), reminder_jobs.
- conversations (contact, provider, mode, last inbound, takeover reason), messages (direction, provider ID, origin, status, media), webhook_events (unique provider event key).
- promotions, promotion_redemptions, campaigns, campaign_recipients, delivery_events, outbox_jobs, site_content.
Use transactional RPC/SQL for capacity holds, redemption limits, invoice sequence, payment application and job claims. RLS deny by default; public catalogue read only for published data; private storage for customer media and invoices; short-lived signed URLs. Service role never browser-side. Admin invite-only, MFA recommended.
## Interfaces
WhatsAppProvider: sendText, sendTemplate, sendMedia, normalizeWebhook, downloadMedia, healthCheck; expose capability flags. Implement Meta only; Evolution can be added after explicit decision and tests. AI provider/model selected from validated server registry; configurable instructions, token/time budgets and structured tool calls. Email and payments use narrow adapters. Mock adapters implement identical contracts and never call live services.
## Endpoints
Public catalogue/availability, POST requests/orders, quote acceptance, checkout session, tokenized tracking; admin authenticated CRUD and payment verification; signed webhooks; authenticated cron. Validate Zod schemas, rate-limit public writes, check upload MIME/size and ownership. Use opaque high-entropy tracking tokens stored hashed. Verify Meta raw-body HMAC and subscription challenge, Stripe raw-body signature, Resend webhook signature; dedupe events, tolerate out-of-order delivery, acknowledge quickly after durable enqueue. Cron claims bounded jobs with leases, retries/backoff and dead-letter state; no reliance on post-response execution. Prevent duplicate sends via unique logical job keys and reconcile ambiguous provider responses.
## Configuration
Bootstrap Supabase URL/keys, encryption master key and cron secret via deployment environment; never editable through browser. Admin can rotate provider credentials encrypted with authenticated encryption and key version; mask on read, never log, reauthenticate for sensitive changes, audit metadata only. Validate endpoints/allowlist to prevent SSRF. Test Connection must be non-destructive. Changes to WhatsApp number/phone ID, Stripe account or email sender may require provider onboarding; do not silently reroute existing conversations or payments. Store provider/account identity with records. Separate test/live projects and credentials, explicit live enablement.
## Operations
Structured redacted logs, error monitoring, database backups and restore drills, private media retention/deletion policy, bounded AI/campaign costs. Document environment variables, migration/seed commands and deployment rollback. Verify current provider docs and plan limits before live setup.


## Implementation notes (updated 2026-12-20 after the mandatory audit)
### Foundations actually used (see TASKS.md → Upstream sources for commits and licences)
- **with-supabase starter**: `lib/supabase/{client,server,proxy}.ts`, `proxy.ts`, `app/auth/*` (login, forgot/update password, confirm, error), env names `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `hasEnvVars` pattern, `cacheComponents: true`. Changes: sign-up removed (owner access is invite-only), the proxy protects `/admin` only (storefront public), Tailwind 3 → 4 (owner-approved), ESLint config switched to the eslint-config-next 16 native flat format (the starter's FlatCompat file crashes with v16).
- **Commerce patterns**: server cart keyed by an http-only cookie with server actions and `useOptimistic` (`components/cart/*`, `lib/services/cart.ts`), variant selection in the URL (`components/product/variant-selector.tsx`), URL-driven gallery, menu filters/search in the URL, Product JSON-LD, sitemap/robots, `next/image`. Shopify types and APIs removed.
- **shadcn/ui v4**: `components/ui/*` (sidebar, table, card, dialog, alert-dialog, sheet, tabs, select, sonner…), sidebar-07 style layout in `app/admin/layout.tsx`. Local changes: `use-mobile` uses `useSyncExternalStore`, skeleton width deterministic, Card has `min-w-0` (React 19 lint / mobile overflow).
- **AI Chatbot patterns**: model registry (`lib/ai/models.ts`), provider resolution through the Vercel AI Gateway (`lib/ai/providers.ts`), tools with `tool()` (`lib/ai/tools.ts`), streaming route + `useChat` playground (`app/api/admin/ai/chat`, `components/admin/ai-playground.tsx`), mock model for tests (`ai/test`). Drizzle, next-auth and the chat persistence schema were **not** adopted (Supabase is the approved data/auth layer).

### Layout
`app/(public)` storefront · `app/auth` starter auth · `app/admin` dashboard (`_actions/` server actions, every one through `runAdmin` → `requireAdmin`) · `app/api/webhooks/{stripe,meta}` · `app/api/cron/{reminders,campaigns}` · `app/api/admin/*` (PDF, media, CSV, AI playground) · `app/media/[key]` public catalogue photos · `lib/domain` pure rules · `lib/services` use-cases · `lib/providers` adapters + mocks · `lib/ai` · `lib/storage` · `lib/auth` · `supabase/migrations`.

### Rendering
Cache Components are on: every runtime read (cookies, search params, clock, store) sits inside `<Suspense>` and request-time code calls `connection()` first. Admin pages read through `readAdmin()` so authorization is checked per page, not only in the layout.

### Data
`lib/db` → mock `Store` (JSON file, serialized transactions mirroring the SQL RPCs). **The Supabase repository adapter is not implemented yet**: `getStore()` refuses `APP_MODE=live`. Schema: `supabase/migrations/20261220120000_init.sql` + `20261220130000_align_v2.sql` (categories, carts, document kinds, conversation/message fields, campaign template/segment, `contacts.preferred_locale`, immutable invoices trigger, function privileges locked to `service_role`, `is_admin()` for `authenticated`, storage buckets `private` and `catalogue`). Neither has been applied to a project.

### Auth
Supabase configured → Supabase Auth session (refreshed in `proxy.ts`) **and** `is_admin()` membership. Supabase not configured (mock demo only) → signed http-only demo cookie unlocked by `ADMIN_DEMO_PASSWORD`, refused in live mode; `proxy.ts` does an optimistic cookie check and `requireAdmin()` verifies fully.

### Providers
Live adapters only when `APP_MODE=live` **and** `LIVE_SENDS_ENABLED=true` and credentials exist (encrypted store first, env fallback). Meta Graph API version `META_GRAPH_VERSION` (default v26.0). WhatsApp marketing goes through `/marketing_messages` (Marketing Messages API) because Meta retires Cloud API marketing sends on 2027-10-13. Webhooks verify signatures on the raw body, acknowledge, then process with `after()`; processing is idempotent. Read-only "Test connection" health checks per provider.

### Storage
`lib/storage`: Supabase Storage in live mode, `MOCK_DATA_DIR/uploads/{private,catalogue}` in mock mode. Keys are random ids; customer media only through the owner-only route with `Content-Security-Policy: default-src 'none'`.

### Internationalisation (approved 2026-12-20, not yet built)
No library (owner choice). Locales `en`, `fr`. Typed dictionaries `lib/i18n/dictionaries/{en,fr}.ts` with a compile-time key check; locale from a `locale` cookie set by the switcher, falling back to `Accept-Language`; `Intl` formatting with `en-CA` / `fr-CA`. Business content that the owner edits (product names, descriptions, policies, hero, AI facts) gets `_fr` fields. Customer language stored on `contacts.preferred_locale` and copied to orders; emails, PDFs, WhatsApp templates (`{name}_{lang}` per Meta template language) and the assistant (`instructions` + reply-in-customer-language rule) use it.
