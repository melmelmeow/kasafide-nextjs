---
name: kasafide-seller-buyer-paymongo
description: Ensure seller-verified users are recognized as verified in the buyer portal and can pay sellers via PayMongo in Kasafide.
---

# Kasafide Seller-Verified Buyer Portal & PayMongo Flow

- **Shared Verification Recognition:** When a user is verified as a seller (`verificationSubmissions` / user verification flags), treat them as verified when accessing buyer portal features (`/module/buyer`) without blocking buyer checkout or payment flows.
- **Auth & RBAC Alignment:** Inspect `src/lib/app-auth.ts`, `src/lib/portal-guard.ts`, `src/app/actions/portal.ts`, and `src/app/actions/kasafide.ts` so dual seller/buyer usage works cleanly without role lockouts.
- **PayMongo & Ledger Integrity:** Connect buyer payment initiation (`/api/paymongo/create-checkout`, `/api/paymongo/create-qr`, and in-chat payment requests) to `payload.payments` (`payer`, `payee`, `listing`, `requestMessage`, `external_id`) and confirm via `/api/paymongo/webhook` with `payload.notifications`.
- **Migrations & Build:** Keep changes within the `payload` schema, use `pnpm exec payload migrate` if schema changes are required, and run `pnpm build` to verify.
