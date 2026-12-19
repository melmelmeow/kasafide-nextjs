import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    -- 1. Users: consent fields, notification settings, forYouEnabled, email-change fields
    ALTER TABLE "payload"."users" ADD COLUMN IF NOT EXISTS "terms_accepted_at" timestamp(3) with time zone;
    ALTER TABLE "payload"."users" ADD COLUMN IF NOT EXISTS "terms_version" varchar;
    ALTER TABLE "payload"."users" ADD COLUMN IF NOT EXISTS "data_consent_at" timestamp(3) with time zone;
    ALTER TABLE "payload"."users" ADD COLUMN IF NOT EXISTS "email_notifications_enabled" boolean DEFAULT true;
    ALTER TABLE "payload"."users" ADD COLUMN IF NOT EXISTS "in_app_notifications_enabled" boolean DEFAULT true;
    ALTER TABLE "payload"."users" ADD COLUMN IF NOT EXISTS "for_you_enabled" boolean DEFAULT true;
    ALTER TABLE "payload"."users" ADD COLUMN IF NOT EXISTS "pending_email" varchar;
    ALTER TABLE "payload"."users" ADD COLUMN IF NOT EXISTS "email_change_code_hash" varchar;
    ALTER TABLE "payload"."users" ADD COLUMN IF NOT EXISTS "email_change_expires_at" timestamp(3) with time zone;

    -- 2. Data Privacy Requests collection
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON t.typnamespace = n.oid WHERE n.nspname = 'payload' AND t.typname = 'enum_data_privacy_requests_request_type') THEN
        CREATE TYPE "payload"."enum_data_privacy_requests_request_type" AS ENUM ('data_export', 'account_deletion');
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON t.typnamespace = n.oid WHERE n.nspname = 'payload' AND t.typname = 'enum_data_privacy_requests_status') THEN
        CREATE TYPE "payload"."enum_data_privacy_requests_status" AS ENUM ('pending', 'in_progress', 'completed', 'rejected');
      END IF;
    END $$;

    CREATE TABLE IF NOT EXISTS "payload"."data_privacy_requests" (
      "id" serial PRIMARY KEY NOT NULL,
      "user_id" integer NOT NULL REFERENCES "payload"."users"("id") ON DELETE CASCADE,
      "request_type" "payload"."enum_data_privacy_requests_request_type" NOT NULL,
      "reason" varchar,
      "status" "payload"."enum_data_privacy_requests_status" DEFAULT 'pending' NOT NULL,
      "admin_notes" varchar,
      "handled_by" varchar,
      "completed_at" timestamp(3) with time zone,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "data_privacy_requests_user_idx" ON "payload"."data_privacy_requests" ("user_id");
    CREATE INDEX IF NOT EXISTS "data_privacy_requests_request_type_idx" ON "payload"."data_privacy_requests" ("request_type");
    CREATE INDEX IF NOT EXISTS "data_privacy_requests_status_idx" ON "payload"."data_privacy_requests" ("status");
    ALTER TABLE "payload"."payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "data_privacy_requests_id" integer;

    -- 3. Listings: multi-document uploads, posterIsOwner, lastVerifiedAt, approvedDocTypes
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON t.typnamespace = n.oid WHERE n.nspname = 'payload' AND t.typname = 'enum_listings_doc_status') THEN
        CREATE TYPE "payload"."enum_listings_doc_status" AS ENUM ('unverified', 'pending', 'action_required', 'verified');
      END IF;
    END $$;

    ALTER TABLE "payload"."listings" ADD COLUMN IF NOT EXISTS "poster_is_owner" boolean DEFAULT true;
    ALTER TABLE "payload"."listings" ADD COLUMN IF NOT EXISTS "last_verified_at" timestamp(3) with time zone;
    ALTER TABLE "payload"."listings" ADD COLUMN IF NOT EXISTS "approved_doc_types" jsonb;
    ALTER TABLE "payload"."listings" ADD COLUMN IF NOT EXISTS "title_doc_path" varchar;
    ALTER TABLE "payload"."listings" ADD COLUMN IF NOT EXISTS "title_doc_status" "payload"."enum_listings_doc_status" DEFAULT 'pending';
    ALTER TABLE "payload"."listings" ADD COLUMN IF NOT EXISTS "seller_id_doc_path" varchar;
    ALTER TABLE "payload"."listings" ADD COLUMN IF NOT EXISTS "seller_id_doc_status" "payload"."enum_listings_doc_status" DEFAULT 'pending';
    ALTER TABLE "payload"."listings" ADD COLUMN IF NOT EXISTS "tax_declaration_doc_path" varchar;
    ALTER TABLE "payload"."listings" ADD COLUMN IF NOT EXISTS "tax_declaration_doc_status" "payload"."enum_listings_doc_status" DEFAULT 'pending';
    ALTER TABLE "payload"."listings" ADD COLUMN IF NOT EXISTS "live_property_photo_path" varchar;
    ALTER TABLE "payload"."listings" ADD COLUMN IF NOT EXISTS "live_property_photo_status" "payload"."enum_listings_doc_status" DEFAULT 'pending';
    ALTER TABLE "payload"."listings" ADD COLUMN IF NOT EXISTS "spa_doc_path" varchar;
    ALTER TABLE "payload"."listings" ADD COLUMN IF NOT EXISTS "spa_doc_status" "payload"."enum_listings_doc_status" DEFAULT 'unverified';

    -- 4. Verification submissions: idNumberHash + duplicate flag
    ALTER TABLE "payload"."verification_submissions" ADD COLUMN IF NOT EXISTS "id_number_hash" varchar;
    ALTER TABLE "payload"."verification_submissions" ADD COLUMN IF NOT EXISTS "duplicate_id_flag" boolean DEFAULT false;
    ALTER TABLE "payload"."verification_submissions" ADD COLUMN IF NOT EXISTS "duplicate_of_submission_id" integer REFERENCES "payload"."verification_submissions"("id") ON DELETE SET NULL;
    CREATE INDEX IF NOT EXISTS "verification_submissions_id_number_hash_idx" ON "payload"."verification_submissions" ("id_number_hash");
    CREATE INDEX IF NOT EXISTS "verification_submissions_duplicate_id_flag_idx" ON "payload"."verification_submissions" ("duplicate_id_flag");

    -- 5. Payments: cash method + receipt fields
    DO $$ BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_enum e
        JOIN pg_type t ON e.enumtypid = t.oid
        JOIN pg_namespace n ON t.typnamespace = n.oid
        WHERE n.nspname = 'payload' AND t.typname = 'enum_payments_method' AND e.enumlabel = 'cash'
      ) THEN
        ALTER TYPE "payload"."enum_payments_method" ADD VALUE 'cash';
      END IF;
    END $$;

    ALTER TABLE "payload"."payments" ADD COLUMN IF NOT EXISTS "receipt_number" varchar;
    ALTER TABLE "payload"."payments" ADD COLUMN IF NOT EXISTS "receipt_date" timestamp(3) with time zone;
    ALTER TABLE "payload"."payments" ADD COLUMN IF NOT EXISTS "seller_confirmed_at" timestamp(3) with time zone;
    CREATE INDEX IF NOT EXISTS "payments_receipt_number_idx" ON "payload"."payments" ("receipt_number");

    -- 6. Enable RLS on new data_privacy_requests table
    ALTER TABLE "payload"."data_privacy_requests" ENABLE ROW LEVEL SECURITY;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "payload"."payload_locked_documents_rels" DROP COLUMN IF EXISTS "data_privacy_requests_id";
    DROP TABLE IF EXISTS "payload"."data_privacy_requests" CASCADE;
    ALTER TABLE "payload"."payments" DROP COLUMN IF EXISTS "seller_confirmed_at";
    ALTER TABLE "payload"."payments" DROP COLUMN IF EXISTS "receipt_date";
    ALTER TABLE "payload"."payments" DROP COLUMN IF EXISTS "receipt_number";
    ALTER TABLE "payload"."verification_submissions" DROP COLUMN IF EXISTS "duplicate_of_submission_id";
    ALTER TABLE "payload"."verification_submissions" DROP COLUMN IF EXISTS "duplicate_id_flag";
    ALTER TABLE "payload"."verification_submissions" DROP COLUMN IF EXISTS "id_number_hash";
  `)
}
