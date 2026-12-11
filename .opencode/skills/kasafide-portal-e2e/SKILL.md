---
name: kasafide-portal-e2e
description: Build and test Kasafide's Next.js 16 frontend, Payload-backed portals, and end-to-end flows for kasafide.com.
---

# Kasafide Portal UI & E2E Testing Skill

## Frontend & Portal Architecture
- Edit App Router pages under `src/app/(frontend)/` and domain components under `src/components/kasafide/` (with primitives in `src/components/ui/`), preserving Tailwind CSS v4 styles in `src/app/(frontend)/styles.css`.
- Keep Payload CMS Admin (`/admin`) separate from custom role portals under `/module/[buyer|seller|admin|super-admin]`.
- Key surfaces to verify:
  - Public & auth: `/`, `/browse` (`BrowseCatalogClient.tsx`, `StaMariaMapSection.tsx`), `/listings/[slug]` (`ListingDetailClient.tsx`), `/auth/signin`, `/auth/signup`, `/auth/forgot-password`
  - Portals: `buyer` (saved, listing viewings, messages, payments, reviews, verification, become-seller), `seller` (post, listings, viewing-requests, messages, payments, moa, tenants, verification), `admin` (listings, users, support, reports, payments, analytics), `super-admin` (admins, audit-trail, support, reports, settings)
  - Shared widgets: `PortalShell.tsx`, `MessengerWorkspace.tsx`, `GuidedTour.tsx`, `MeowrieAssistant.tsx`, `MoaDocument.tsx`

## End-to-End & Container Verification
1. Verify `pnpm build` succeeds cleanly with `output: 'standalone'` and no missing `NEXT_PUBLIC_*` build-time variables.
2. Test role-based access and redirects across buyer, seller, admin, and super-admin routes.
3. Verify Santa Maria barangay filtering, self-hosted Supabase media uploads, viewing requests, in-chat PayMongo payment requests, and Meowrie live-agent support escalation.

