import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "payload"."enum_listings_ownership_verification_status" AS ENUM('unverified', 'pending', 'action_required', 'verified');
  CREATE TYPE "payload"."enum__listings_v_version_ownership_verification_status" AS ENUM('unverified', 'pending', 'action_required', 'verified');
  ALTER TYPE "payload"."enum_users_account_status" ADD VALUE 'action_required' BEFORE 'verified';
  ALTER TYPE "payload"."enum__users_v_version_account_status" ADD VALUE 'action_required' BEFORE 'verified';
  ALTER TYPE "payload"."enum_listings_ownership_doc_type" ADD VALUE 'cct' BEFORE 'deed_of_sale';
  ALTER TYPE "payload"."enum_listings_ownership_doc_type" ADD VALUE 'spa_authorization';
  ALTER TYPE "payload"."enum__listings_v_version_ownership_doc_type" ADD VALUE 'cct' BEFORE 'deed_of_sale';
  ALTER TYPE "payload"."enum__listings_v_version_ownership_doc_type" ADD VALUE 'spa_authorization';
  ALTER TYPE "payload"."enum_verification_submissions_status" ADD VALUE 'action_required' BEFORE 'approved';
  ALTER TYPE "payload"."enum__verification_submissions_v_version_status" ADD VALUE 'action_required' BEFORE 'approved';
  ALTER TABLE "payload"."users" ADD COLUMN "phone_verified" boolean DEFAULT false;
  ALTER TABLE "payload"."_users_v" ADD COLUMN "version_phone_verified" boolean DEFAULT false;
  ALTER TABLE "payload"."listings" ADD COLUMN "ownership_verification_status" "payload"."enum_listings_ownership_verification_status" DEFAULT 'pending';
  ALTER TABLE "payload"."listings" ADD COLUMN "latitude" numeric;
  ALTER TABLE "payload"."listings" ADD COLUMN "longitude" numeric;
  ALTER TABLE "payload"."_listings_v" ADD COLUMN "version_ownership_verification_status" "payload"."enum__listings_v_version_ownership_verification_status" DEFAULT 'pending';
  ALTER TABLE "payload"."_listings_v" ADD COLUMN "version_latitude" numeric;
  ALTER TABLE "payload"."_listings_v" ADD COLUMN "version_longitude" numeric;
  ALTER TABLE "payload"."verification_submissions" ADD COLUMN "ocr_extracted" jsonb;
  ALTER TABLE "payload"."verification_submissions" ADD COLUMN "rejection_code" varchar;
  ALTER TABLE "payload"."_verification_submissions_v" ADD COLUMN "version_ocr_extracted" jsonb;
  ALTER TABLE "payload"."_verification_submissions_v" ADD COLUMN "version_rejection_code" varchar;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload"."users" ALTER COLUMN "account_status" SET DATA TYPE text;
  ALTER TABLE "payload"."users" ALTER COLUMN "account_status" SET DEFAULT 'unverified'::text;
  DROP TYPE "payload"."enum_users_account_status";
  CREATE TYPE "payload"."enum_users_account_status" AS ENUM('unverified', 'pending', 'verified', 'rejected', 'suspended');
  ALTER TABLE "payload"."users" ALTER COLUMN "account_status" SET DEFAULT 'unverified'::"payload"."enum_users_account_status";
  ALTER TABLE "payload"."users" ALTER COLUMN "account_status" SET DATA TYPE "payload"."enum_users_account_status" USING "account_status"::"payload"."enum_users_account_status";
  ALTER TABLE "payload"."_users_v" ALTER COLUMN "version_account_status" SET DATA TYPE text;
  ALTER TABLE "payload"."_users_v" ALTER COLUMN "version_account_status" SET DEFAULT 'unverified'::text;
  DROP TYPE "payload"."enum__users_v_version_account_status";
  CREATE TYPE "payload"."enum__users_v_version_account_status" AS ENUM('unverified', 'pending', 'verified', 'rejected', 'suspended');
  ALTER TABLE "payload"."_users_v" ALTER COLUMN "version_account_status" SET DEFAULT 'unverified'::"payload"."enum__users_v_version_account_status";
  ALTER TABLE "payload"."_users_v" ALTER COLUMN "version_account_status" SET DATA TYPE "payload"."enum__users_v_version_account_status" USING "version_account_status"::"payload"."enum__users_v_version_account_status";
  ALTER TABLE "payload"."listings" ALTER COLUMN "ownership_doc_type" SET DATA TYPE text;
  ALTER TABLE "payload"."listings" ALTER COLUMN "ownership_doc_type" SET DEFAULT 'tct'::text;
  DROP TYPE "payload"."enum_listings_ownership_doc_type";
  CREATE TYPE "payload"."enum_listings_ownership_doc_type" AS ENUM('tct', 'deed_of_sale', 'tax_declaration');
  ALTER TABLE "payload"."listings" ALTER COLUMN "ownership_doc_type" SET DEFAULT 'tct'::"payload"."enum_listings_ownership_doc_type";
  ALTER TABLE "payload"."listings" ALTER COLUMN "ownership_doc_type" SET DATA TYPE "payload"."enum_listings_ownership_doc_type" USING "ownership_doc_type"::"payload"."enum_listings_ownership_doc_type";
  ALTER TABLE "payload"."_listings_v" ALTER COLUMN "version_ownership_doc_type" SET DATA TYPE text;
  ALTER TABLE "payload"."_listings_v" ALTER COLUMN "version_ownership_doc_type" SET DEFAULT 'tct'::text;
  DROP TYPE "payload"."enum__listings_v_version_ownership_doc_type";
  CREATE TYPE "payload"."enum__listings_v_version_ownership_doc_type" AS ENUM('tct', 'deed_of_sale', 'tax_declaration');
  ALTER TABLE "payload"."_listings_v" ALTER COLUMN "version_ownership_doc_type" SET DEFAULT 'tct'::"payload"."enum__listings_v_version_ownership_doc_type";
  ALTER TABLE "payload"."_listings_v" ALTER COLUMN "version_ownership_doc_type" SET DATA TYPE "payload"."enum__listings_v_version_ownership_doc_type" USING "version_ownership_doc_type"::"payload"."enum__listings_v_version_ownership_doc_type";
  ALTER TABLE "payload"."verification_submissions" ALTER COLUMN "status" SET DATA TYPE text;
  ALTER TABLE "payload"."verification_submissions" ALTER COLUMN "status" SET DEFAULT 'pending'::text;
  DROP TYPE "payload"."enum_verification_submissions_status";
  CREATE TYPE "payload"."enum_verification_submissions_status" AS ENUM('pending', 'approved', 'rejected');
  ALTER TABLE "payload"."verification_submissions" ALTER COLUMN "status" SET DEFAULT 'pending'::"payload"."enum_verification_submissions_status";
  ALTER TABLE "payload"."verification_submissions" ALTER COLUMN "status" SET DATA TYPE "payload"."enum_verification_submissions_status" USING "status"::"payload"."enum_verification_submissions_status";
  ALTER TABLE "payload"."_verification_submissions_v" ALTER COLUMN "version_status" SET DATA TYPE text;
  ALTER TABLE "payload"."_verification_submissions_v" ALTER COLUMN "version_status" SET DEFAULT 'pending'::text;
  DROP TYPE "payload"."enum__verification_submissions_v_version_status";
  CREATE TYPE "payload"."enum__verification_submissions_v_version_status" AS ENUM('pending', 'approved', 'rejected');
  ALTER TABLE "payload"."_verification_submissions_v" ALTER COLUMN "version_status" SET DEFAULT 'pending'::"payload"."enum__verification_submissions_v_version_status";
  ALTER TABLE "payload"."_verification_submissions_v" ALTER COLUMN "version_status" SET DATA TYPE "payload"."enum__verification_submissions_v_version_status" USING "version_status"::"payload"."enum__verification_submissions_v_version_status";
  ALTER TABLE "payload"."users" DROP COLUMN "phone_verified";
  ALTER TABLE "payload"."_users_v" DROP COLUMN "version_phone_verified";
  ALTER TABLE "payload"."listings" DROP COLUMN "ownership_verification_status";
  ALTER TABLE "payload"."listings" DROP COLUMN "latitude";
  ALTER TABLE "payload"."listings" DROP COLUMN "longitude";
  ALTER TABLE "payload"."_listings_v" DROP COLUMN "version_ownership_verification_status";
  ALTER TABLE "payload"."_listings_v" DROP COLUMN "version_latitude";
  ALTER TABLE "payload"."_listings_v" DROP COLUMN "version_longitude";
  ALTER TABLE "payload"."verification_submissions" DROP COLUMN "ocr_extracted";
  ALTER TABLE "payload"."verification_submissions" DROP COLUMN "rejection_code";
  ALTER TABLE "payload"."_verification_submissions_v" DROP COLUMN "version_ocr_extracted";
  ALTER TABLE "payload"."_verification_submissions_v" DROP COLUMN "version_rejection_code";
  DROP TYPE "payload"."enum_listings_ownership_verification_status";
  DROP TYPE "payload"."enum__listings_v_version_ownership_verification_status";`)
}
