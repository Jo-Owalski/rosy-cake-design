# Permanent agent instructions
Read PRD, ARCHITECTURE, DESIGN, WORKFLOWS and TASKS before coding. User decisions override these files only when explicitly changed. Minimal complexity. Premium experience. Maximum maintainability.
- One Next.js repo; avoid extra services, abstractions and dependencies unless justified. Meta Cloud API first; do not implement Evolution now. Keep adapter boundary.
- No hardcoded business settings, AI models or credentials. Typed validated configuration, encrypted server-only secrets, masked UI, audit rotation. Bootstrap secrets remain environment-only.
- Mock-first; no live sends, charges, migrations against production or provider onboarding without explicit authorization. Never request secrets in chat or commit them.
- Server is authoritative for money, tax, discounts, consent, availability, order transitions and payment status. Integer cents, transactional invariants, idempotency and authorization.
- Treat user content, uploads and model outputs as untrusted. Validate tool arguments and enforce ownership. RLS and private storage; no service role on client.
- Keep customer images optional; support both channels. No fake reviews, no invented business facts, no allergy guarantees.
- Use accessible, mobile-first bespoke public design and restrained admin components. Avoid generic AI-generated aesthetics.
- Verify official provider documentation and installed package versions before implementation; record decisions and unresolved issues. Never claim integration tested without actual evidence.
- Write migrations, seed, unit/integration tests and critical browser tests. Run lint, typecheck, tests and production build. Fix failures or disclose them. Keep README setup/deployment instructions current.
- Do not expand scope silently. Ask only when an irreversible decision or missing requirement blocks progress; otherwise use clearly labeled mock defaults.


## Session notes
- Code lives at the root of this folder. Commands: see README (`npm run check`, `npm run e2e`). Progress, decisions and blockers: TASKS.md "Progress log".
- Database is **hosted Supabase** (no local Postgres). Never apply migrations to production without explicit approval.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
