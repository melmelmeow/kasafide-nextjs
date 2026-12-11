---
name: kasafide-payload-db
description: Manage Payload CMS 4.0 beta collections, PostgreSQL migrations, and self-hosted Supabase schema boundaries on Kasafide's Hostinger VPS.
---

# Kasafide Payload CMS 4 & PostgreSQL Skill

## Scope & Guardrails
- Target Payload CMS 4.0 beta (`src/payload.config.ts`) backed by PostgreSQL 16 on the Hostinger VPS (`srv1824055.hstgr.cloud`) using `@payloadcms/db-postgres` with `schemaName: 'payload'` and `push: false`.
- Keep all 15 Payload collections under the `payload` schema (`payload.users`, `payload.listings`, `payload.payments`, `payload.payload_migrations`, etc.) and keep self-hosted Supabase GoTrue/Storage isolated under the `auth` schema and `SUPABASE_PUBLIC_BUCKET` / `SUPABASE_PRIVATE_BUCKET`.
- Never enable `push: true`; generate migrations and run `pnpm exec payload migrate` locally and against production, ensuring `prodMigrations` runs cleanly when the `kasafide` Docker container starts on `kasafide.com`.

## Core Collections & Touchpoints
- Regenerate `src/payload-types.ts` whenever `src/payload.config.ts` or collection schemas change.
- Maintain relational integrity across:
  - `users` (`savedListings`, `ewallet*`, `bank*`, `onboardingCompletedAt`) and `admins` (`/admin` staff access)
  - `listings` (seller & `barangays` in Sta. Maria, Bulacan) and `viewingRequests` (`buyer`, `seller`, `listing`)
  - `messages` (direct chat, in-chat payment requests, live-agent `support`), `payments` (`payer`, `payee`, `listing`, `requestMessage`), and `reviews` (`buyer` to `listing`)
  - `verificationSubmissions` (`users`, `media` in private bucket), `listingReports` (`reporter`, `listing`), `notifications` (`recipient`), `auditLogs`, `media`, `folders`, and `tags`

## Workflow & Verification
1. Inspect collection configs and `src/payload-types.ts` before modifying fields or hooks.
2. Generate the migration and apply it with `pnpm exec payload migrate`.
3. Run `pnpm build` to verify Payload types, local API calls (`getPayloadClient`), and standalone Next.js build output.

