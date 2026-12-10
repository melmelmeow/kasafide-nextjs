import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload"."listing_reports" ALTER COLUMN "reporter_id" DROP NOT NULL;
  ALTER TABLE "payload"."_listing_reports_v" ALTER COLUMN "version_reporter_id" DROP NOT NULL;
  ALTER TABLE "payload"."payments" ADD COLUMN "platform_fee_amount" numeric;
  ALTER TABLE "payload"."payments" ADD COLUMN "seller_net_amount" numeric;
  ALTER TABLE "payload"."payments" ADD COLUMN "released_at" timestamp(3) with time zone;
  ALTER TABLE "payload"."payments" ADD COLUMN "payout_reference" varchar;
  ALTER TABLE "payload"."payments" ADD COLUMN "payout_account_label" varchar;
  ALTER TABLE "payload"."payments" ADD COLUMN "released_by" varchar;
  ALTER TABLE "payload"."_payments_v" ADD COLUMN "version_platform_fee_amount" numeric;
  ALTER TABLE "payload"."_payments_v" ADD COLUMN "version_seller_net_amount" numeric;
  ALTER TABLE "payload"."_payments_v" ADD COLUMN "version_released_at" timestamp(3) with time zone;
  ALTER TABLE "payload"."_payments_v" ADD COLUMN "version_payout_reference" varchar;
  ALTER TABLE "payload"."_payments_v" ADD COLUMN "version_payout_account_label" varchar;
  ALTER TABLE "payload"."_payments_v" ADD COLUMN "version_released_by" varchar;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload"."listing_reports" ALTER COLUMN "reporter_id" SET NOT NULL;
  ALTER TABLE "payload"."_listing_reports_v" ALTER COLUMN "version_reporter_id" SET NOT NULL;
  ALTER TABLE "payload"."payments" DROP COLUMN "platform_fee_amount";
  ALTER TABLE "payload"."payments" DROP COLUMN "seller_net_amount";
  ALTER TABLE "payload"."payments" DROP COLUMN "released_at";
  ALTER TABLE "payload"."payments" DROP COLUMN "payout_reference";
  ALTER TABLE "payload"."payments" DROP COLUMN "payout_account_label";
  ALTER TABLE "payload"."payments" DROP COLUMN "released_by";
  ALTER TABLE "payload"."_payments_v" DROP COLUMN "version_platform_fee_amount";
  ALTER TABLE "payload"."_payments_v" DROP COLUMN "version_seller_net_amount";
  ALTER TABLE "payload"."_payments_v" DROP COLUMN "version_released_at";
  ALTER TABLE "payload"."_payments_v" DROP COLUMN "version_payout_reference";
  ALTER TABLE "payload"."_payments_v" DROP COLUMN "version_payout_account_label";
  ALTER TABLE "payload"."_payments_v" DROP COLUMN "version_released_by";`)
}
