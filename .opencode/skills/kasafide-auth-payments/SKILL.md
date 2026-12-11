---
name: kasafide-auth-payments
description: Audit and maintain Kasafide's tri-hybrid auth (Payload + self-hosted Supabase + Google OAuth) and PayMongo webhook flow on kasafide.com.
---

# Kasafide Auth, RBAC & PayMongo Skill

## Tri-Hybrid Auth & Reverse-Proxy Rules
- Resolve sessions exclusively through `src/lib/app-auth.ts` across:
  1. Payload Local Auth (`app-session` HTTP-only JWT cookie)
  2. Self-hosted Supabase GoTrue (`@supabase/ssr` on Hostinger VPS `srv1824055.hstgr.cloud`)
  3. NextAuth.js Google OAuth synced into `payload.users` via `src/lib/oauth-user-sync.ts`
- Ensure callback URLs, cookies, and OAuth redirects respect `https://kasafide.com` (`NEXT_PUBLIC_SITE_URL` / `AUTH_URL`) and forwarded proxy headers (`X-Forwarded-Proto`, `Host`) inside the Docker container.
- Enforce role isolation with `src/lib/portal-guard.ts` across `/module/buyer`, `/module/seller`, `/module/admin`, and `/module/super-admin`.

## PayMongo Checkout, QR Ph & Production Webhooks
- Keep `PAYMONGO_SECRET_KEY`, `PAYMONGO_WEBHOOK_SECRET`, `PAYLOAD_SECRET`, `AUTH_SECRET`, and `SUPABASE_SERVICE_ROLE_KEY` server-only and loaded at container runtime (never hardcoded or committed).
- Coordinate `/api/paymongo/create-checkout`, `/api/paymongo/create-qr`, and `/api/paymongo/webhook` with `payload.payments` and `payload.notifications`:
  - Record `'pending'` payments with `external_id` upon creating a checkout session or QR Ph intent.
  - Require HMAC `Paymongo-Signature` verification on `/api/paymongo/webhook` in production on `kasafide.com` (`PAYMONGO_WEBHOOK_SECRET` set).
  - Transition verified webhooks to `'confirmed'` and trigger buyer and seller receipt notifications.

## Verification
- Check `/api/app-auth/*`, `/api/paymongo/*`, and server actions (`src/app/actions/kasafide.ts`, `src/app/actions/portal.ts`) for auth bypasses, cross-role leaks, or missing signature checks.
- Run `pnpm build` after updates.

