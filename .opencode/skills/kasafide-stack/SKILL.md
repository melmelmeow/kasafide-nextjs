---
name: kasafide-stack
description: Production architecture, Hostinger VPS deployment, Payload CMS 4 PostgreSQL, and self-hosted Supabase conventions for Kasafide (kasafide.com).
---

# Kasafide Production & Architecture Conventions

- **Production Environment:** Live at `https://kasafide.com` (`NEXT_PUBLIC_SITE_URL`, `AUTH_URL`) running inside a Docker standalone container (`127.0.0.1:3000`) on a Hostinger VPS (`srv1824055.hstgr.cloud`) behind a reverse proxy forwarding `Host`, `X-Forwarded-For`, and `X-Forwarded-Proto`.
- **Application Stack:** Next.js 16 App Router, React 19, Payload CMS 4.0 beta (`schemaName: 'payload'`, `push: false`), PostgreSQL 16, self-hosted Supabase (GoTrue Auth & Storage buckets), Tailwind CSS v4, and `pnpm`.
- **Auth & Roles:** Route session checks through `src/lib/app-auth.ts` (Payload JWT `app-session`, self-hosted Supabase SSR, and NextAuth Google OAuth via `src/lib/oauth-user-sync.ts`) and enforce RBAC through `src/lib/portal-guard.ts` (`buyer`, `seller`, `admin`, `superadmin`).
- **Database & Migrations:** Never rely on automatic schema push; generate and apply migrations via `pnpm exec payload migrate` and keep `prodMigrations` safe for container startup. Respect the `payload` schema vs. self-hosted Supabase `auth` schema boundary.
- **Payments & Secrets:** Inject secrets at runtime via environment files (`.env.production` / `.env.development`—never bake secrets into Docker images), keep `PAYMONGO_SECRET_KEY`, `PAYMONGO_WEBHOOK_SECRET`, and `SUPABASE_SERVICE_ROLE_KEY` server-only, and preserve HMAC verification on `/api/paymongo/webhook`.
- **Verification:** Run `pnpm build` and verify Docker/reverse-proxy compatibility before finishing changes.

