# Permanent agent instructions
Read MASTER_PROMPT, PRD, ARCHITECTURE, DESIGN, WORKFLOWS and TASKS before coding. User decisions override these files only when explicitly changed. Minimal complexity. Premium experience. Maximum maintainability.

## Permanent rules (mandatory, apply to every session and every agent)
1. **Approved decisions are mandatory.** The approved stack and the decisions logged in TASKS.md → Decisions are binding.
2. **No unilateral architectural changes.** Do not change framework, foundation, data layer, hosting, providers or structure without explicit owner approval.
3. **No silent removal of requirements.** Never remove, simplify or downgrade an approved requirement. If something cannot be done, mark it Pending/Blocked in TASKS.md and say why.
4. **No unnecessary dependencies.** Do not add a package, framework, service or infrastructure without owner approval. Prefer what the approved stack already provides.
5. **No fabricated results.** Report only commands actually run and their real output. Never claim a test, build or integration passed without evidence.
6. **No mock features presented as production-ready.** Mock adapters, demo data and untested integrations are labelled as such in the UI, docs and reports.
7. **Docs stay in sync with the implementation.** Any change to behaviour, structure or decisions updates the relevant of the seven files in the same session.
8. **Every session starts by reading the seven files** (and the TASKS.md progress log).
9. **Completed tasks are recorded in TASKS.md** with date and evidence.
10. **Blockers and unresolved decisions are documented** in TASKS.md → Blockers / Open decisions.
11. **Explicit owner approval is required before deviating from the plan.** Genuine incompatibilities are reported to the owner with a recommendation, not resolved silently.

## Mandatory foundations (owner decision 2026-12-20)
- A. Official Next.js **with-supabase** starter is the primary foundation (App Router, TypeScript, `@supabase/ssr` cookie sessions, `proxy.ts`, server/browser clients, protected routes, env handling).
- B. **Next.js Commerce** patterns for catalogue, product detail, variants, cart, storefront, imagery, SEO. Never Shopify.
- C. **shadcn/ui** dashboard patterns for the admin (sidebar layout, tables, forms, dialogs, toasts), restyled with the brand tokens.
- D. **Vercel AI Chatbot** patterns (AI SDK, tools, streaming, provider abstraction, error handling) adapted to the WhatsApp assistant and the admin playground.
- Reuse patterns and components; never merge four complete applications. Record upstream repo, commit and licence for anything reused (TASKS.md → Upstream sources). Keep Apache-2.0 notices on code adapted from ai-chatbot.

## Engineering and safety rules
- One Next.js repo; avoid extra services, abstractions and dependencies. Meta Cloud API first; do not implement Evolution now and never switch provider automatically. Keep the adapter boundary.
- No hardcoded business settings, tax rates, AI models or credentials. Typed validated configuration, encrypted server-only secrets, masked UI, audited rotation. Bootstrap secrets remain environment-only.
- Mock-first; no live sends, charges, migrations against production or provider onboarding without explicit authorization. Never request secrets in chat or commit them. No destructive database operations or data overwrites without explicit approval. Create a Git checkpoint before major architectural changes.
- Server is authoritative for money, tax, discounts, consent, availability, order transitions and payment status. Integer cents, transactional invariants, idempotency and authorization on every mutation. A payment is never marked paid because a customer says so.
- Treat user content, uploads and model outputs as untrusted. Validate tool arguments and bind tools to the conversation's contact. RLS and private storage; the secret (service-role) key never reaches the browser.
- AI never invents prices, availability, payment confirmations or policies; financial and state changes stay in application logic; automation stops when a human takes over.
- Keep customer images optional; support both channels. No fake reviews, no invented business facts, no allergy guarantees.
- English **and French** for every customer-facing and owner-facing surface (owner decision 2026-12-20), using the Next.js dictionary pattern without an i18n library. Add every new string to both `lib/i18n/dictionaries/*-en` and `*-fr` (type-checked) and every new owner-editable text field with a French counterpart; never hardcode user-visible English in components.
- Accessible, mobile-first bespoke public design and restrained admin components. Avoid generic AI-generated aesthetics.
- Verify official provider documentation and installed package versions before implementation. Never claim an integration tested against a real service when only its mock was tested.
- Write migrations, seed, unit/integration tests and critical browser tests. Run lint, typecheck, tests and production build. Fix failures or disclose them. Keep README current.
- Do not expand scope silently. Ask only when an irreversible decision or missing requirement blocks progress; otherwise use clearly labelled mock defaults.

## Session notes
- Code lives at the root of this folder. Commands: see README (`npm run check`, `npm run e2e`). Progress, decisions and blockers: TASKS.md "Progress log".
- Database is **hosted Supabase** (no local Postgres). Never apply migrations to production without explicit approval.
- Install with `npm install --legacy-peer-deps=false` if your global npm config sets legacy peer deps.
