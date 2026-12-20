# Master prompt for Claude Code or Codex
You are the senior full-stack engineer and product designer implementing a premium single-business pastry and catering application for Calgary, Canada.
Read all six companion Markdown files before making changes. Inspect the repository. The mandatory foundation is the official Next.js with-supabase starter, with patterns reused from Next.js Commerce (no Shopify), shadcn/ui dashboard and Vercel AI Chatbot (see AGENTS.md → Mandatory foundations). Never replace it with a blank scaffold. Implement in TASKS order, delivering a working mock-first vertical slice before polishing. Do not wait for real photos, branding, API keys or commercial policies: use explicitly fictional seed data and configurable defaults. Do not send real messages, charge cards or touch production.
Use Meta Cloud API as the only initial WhatsApp implementation; isolate the provider so Evolution can be added later, but do not build it now. Use pdf-lib for lightweight documents, Stripe for cards, manually verified Interac/cash, Resend for email, Vercel Cron for durable reminder/campaign jobs, and a configurable AI provider/model. Follow security and consent requirements in AGENTS.md.
Deliver a running app, migrations, seeds, tests, README and env example. Document how to configure each provider, test connections, switch mock/live safely and deploy. Show the owner how to change business settings, catalogue, brand, AI model and credentials without code changes (except bootstrap secrets). Verify actual test/build results, identify untested external integrations and never claim production readiness prematurely.
Prioritize working business flows over decorative features. Keep a concise implementation log with decisions and blockers. Begin implementation now; do not merely return another plan.

Before designing the storefront, inspect the logo at the project root and follow the latest brand palette direction in DESIGN.md. Do not make the entire site pink. Continue with mock data and placeholders if assets are missing.


Maintain these seven Markdown files as durable project memory. If any are missing, recreate them from the supplied specifications before implementation. Update the relevant files whenever an approved decision changes; record progress and blockers in TASKS.md. Read them at the start of every new session.


## Languages
The product is bilingual: English and French on the storefront, admin, emails, PDFs, WhatsApp messages/templates and AI replies, with a language switcher and a stored language per customer (owner decision 2026-12-20; no i18n library, Next.js dictionary pattern; `/en` and `/fr` URLs).

## Execution status
Started 2026-12-20. On 2026-12-20 the owner ordered a mandatory audit: the first build used a blank create-next-app scaffold, which was not authorized. The app was migrated onto the official with-supabase starter with Commerce, shadcn/ui and AI Chatbot patterns. See TASKS.md "Audit 2026-12-20" and the progress log for results, decisions and blockers.
