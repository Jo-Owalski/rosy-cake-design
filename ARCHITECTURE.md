# Architecture
One Next.js App Router TypeScript repository on Vercel (commercially appropriate plan), Supabase Postgres/Auth/Storage, Tailwind and shadcn/ui for admin, bespoke public UI. Use official Next/Supabase starter; optional Drizzle only if it simplifies migrations, otherwise SQL migrations. Vercel AI SDK for provider abstraction; direct Meta Cloud API HTTP adapter, Stripe SDK, Resend, pdf-lib, Vercel Cron. No extra infrastructure by default.
## Layout
`app/(public)`, `app/admin`, `app/api/webhooks/{meta,stripe,resend}`, `app/api/cron`, `lib/domain`, `lib/providers`, `lib/auth`, `lib/db`, `supabase/migrations`, `tests`, `fixtures`. Server components by default; route handlers/server actions validate inputs and authorize every mutation. Keep domain services independent of UI and providers.
## Data model
UUID primary keys; timestamps UTC; local dates interpreted in America/Edmonton. Money integer CAD cents; rates in basis points. Foreign keys, unique constraints and indexes on status, date, normalized phone and external IDs.
- business_settings, integration_settings (nonsecret), encrypted_credentials (server only), admin_profiles, audit_events.
- products, variants, product_media, service_options, availability_rules, capacity_slots, blocked_dates.
- contacts, contact_tags, consent_events (channel, status, source, timestamp, evidence), suppressions.
- orders (source, contact, fulfillment, requested date, status, currency, immutable price snapshot), order_items, order_media, quotes (version, expiry, totals, acceptance), reservations (expiry, slot, quantity).
- payments (amount, method, state, external ID, verified_at), refunds, invoices (unique number, immutable snapshot, private file), receipts, reminder_jobs.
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


## Implementation notes (2026-12-20)
- **Supabase is hosted (supabase.com), no local database** — owner decision. Schema: `supabase/migrations/20261220120000_init.sql` (tables above, RLS deny-by-default, public read of published catalogue, admin policies via `is_admin()`, RPCs `reserve_capacity`, `next_invoice_number`, `redeem_promotion`, `claim_reminder_jobs`, private buckets `order-media`, `invoices`). Not yet applied to a project.
- Next.js 16.5 with `cacheComponents: false`; `proxy.ts` (ex-middleware) not used — admin pages, server actions and admin route handlers each check the session.
- Data access goes through `lib/db` → mock `Store` (serialized transactions, JSON file) today; Supabase adapter next. Domain rules in `lib/domain` are pure and unit tested; use-cases in `lib/services`.
- Providers: `lib/providers/{payments,email,whatsapp,ai}` with mock twins. Live adapters only when `APP_MODE=live` **and** `LIVE_SENDS_ENABLED=true`.
- Credentials: AES-256-GCM with key version (`lib/security/crypto.ts`); UI pending. Bootstrap secrets in env only.
