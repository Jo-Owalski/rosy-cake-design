# Product requirements
## Mission
Build a single-business pastry storefront and mobile-first operations dashboard for an existing Calgary bakery, with catering as a configurable service. English and French UI (owner decision 2026-12-20), CAD, America/Edmonton timezone. Minimal complexity, premium experience, maximum maintainability. Launch with fictional data and no live external credentials.
## MVP
- Public home, catalogue with owner-editable categories, product detail, gallery, cart (multiple items per order), custom cake/catering request, contact, policies, order tracking. Guest checkout; no mandatory customer account.
- Fixed-price products with variants, servings, flavours, inscriptions, lead times, stock/capacity and pickup/delivery. Custom cakes and catering require owner-approved quotes. Capture date, contact, description, dietary/allergy notes and optional multiple inspiration photos; never require a photo or promise an exact replica.
- Unified orders and requests from website and WhatsApp; preserve source, history and attachments. Owner can also enter orders manually.
- Mobile admin: overview, orders/calendar, quotes, payments/documents, catalogue and categories, contacts, conversations (WhatsApp takeover/resume), campaigns, promotions, analytics, business/notification/AI/integration settings. Search and filters; minimal metrics (orders, outstanding balances, revenue from verified payments).
- Contacts: normalize phone to E.164, deduplicate carefully, CSV import preview/export, tags and dynamic segments, separate consent per channel, order history. Do not infer marketing consent from friendship or purchase.
- Promotions: fixed/percentage discounts, validity, eligible products, minimum spend, usage limits, optional code and storefront visibility. Server validates at checkout; snapshot applied discount.
- Communications: independent manual email/WhatsApp campaigns, select consented contacts or segments, AI-assisted draft, preview/test, confirm recipient count, individual sends, status and failure reporting, unsubscribe. No complex automation or external CRM.
- Payments: Stripe hosted Checkout, Interac manually verified, cash recorded by owner; configurable deposits and due dates, multiple partial payments, payment history, reminders (7/3/1 days configurable, email and/or WhatsApp), refunds and outstanding balances. Never mark paid on a customer's claim.
- Documents (pdf-lib only): quotations, invoices, receipts per payment and final paid invoices, with logo, business and customer details, unique number, items, taxes, total, deposit, payments, balance, due dates and status. Issued documents are immutable. Tax rates are owner settings and must be validated by an accountant.
- AI assistant on WhatsApp; configurable provider/model, editable instructions and business facts, enable/disable, server tools; human takeover and resume. The owner keeps replying from the WhatsApp Business app (coexistence); the admin Conversations page is for oversight, takeover/resume and replies when away from the phone (reconciled 2026-12-20 with the audit request for conversation management).
- Languages: EN/FR on every surface, language switcher, per-customer preferred language used for emails, PDFs, WhatsApp templates and AI replies.
- Editable brand, pages, photos, opening hours, policies, business details, delivery rules, tax settings, provider settings and assistant instructions. Local SEO and optional Google review request after fulfillment.
## Non-goals
No multi-tenancy, mobile app, full CMS, accounting suite, group/channel automation, separate chat UI, microservices, Redis, n8n or Evolution adapter at launch.
## Launch gates
Mock demo first; live launch requires actual branding, prices, operating policies, food-business/licensing and tax review, privacy/CASL review, Meta coexistence eligibility and echo test, approved templates, verified email domain, Stripe onboarding and backup/restore test. Never represent mocks as real customer data.


## Status note (2026-12-20)
Mock demo running on the approved foundations with the actual brand (Rosy Cake Design logo). All data fictional. Launch gates above remain open; see TASKS.md. EN/FR implemented in mock mode (TASKS phase 8); French business texts are demo translations to be reviewed by the owner.
