import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    -- 1. Extend listings status enum with 'expired'
    DO $$ BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_enum e
        JOIN pg_type t ON e.enumtypid = t.oid
        JOIN pg_namespace n ON t.typnamespace = n.oid
        WHERE n.nspname = 'payload' AND t.typname = 'enum_listings_status' AND e.enumlabel = 'expired'
      ) THEN
        ALTER TYPE "payload"."enum_listings_status" ADD VALUE 'expired';
      END IF;
    END $$;

    -- 2. Listings: registry_of_deeds, title_number, expires_at, price_range CHECK, uniq_title
    ALTER TABLE "payload"."listings" ADD COLUMN IF NOT EXISTS "registry_of_deeds" varchar;
    ALTER TABLE "payload"."listings" ADD COLUMN IF NOT EXISTS "title_number" varchar;
    ALTER TABLE "payload"."listings" ADD COLUMN IF NOT EXISTS "expires_at" timestamp(3) with time zone;

    CREATE INDEX IF NOT EXISTS "listings_registry_of_deeds_idx" ON "payload"."listings" USING btree ("registry_of_deeds");
    CREATE INDEX IF NOT EXISTS "listings_title_number_idx" ON "payload"."listings" USING btree ("title_number");
    CREATE INDEX IF NOT EXISTS "listings_expires_at_idx" ON "payload"."listings" USING btree ("expires_at");

    CREATE UNIQUE INDEX IF NOT EXISTS "uniq_title"
      ON "payload"."listings" ("registry_of_deeds", "title_number")
      WHERE "registry_of_deeds" IS NOT NULL AND "title_number" IS NOT NULL;

    DO $$ BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'price_range'
          AND conrelid = '"payload"."listings"'::regclass
      ) THEN
        ALTER TABLE "payload"."listings"
          ADD CONSTRAINT "price_range" CHECK (
            ("listing_type"::text = 'rent' AND "price" BETWEEN 500 AND 500000) OR
            ("listing_type"::text = 'sale' AND "price" BETWEEN 50000 AND 500000000)
          ) NOT VALID;
      END IF;
    END $$;

    -- 3. Verification submissions: sha256 unique document hash
    ALTER TABLE "payload"."verification_submissions" ADD COLUMN IF NOT EXISTS "sha256" varchar;
    CREATE UNIQUE INDEX IF NOT EXISTS "uniq_doc_hash"
      ON "payload"."verification_submissions" ("sha256")
      WHERE "sha256" IS NOT NULL;

    -- 4. Remove reviews collection tables & lock rels
    ALTER TABLE "payload"."payload_locked_documents_rels" DROP COLUMN IF EXISTS "reviews_id";
    DROP TABLE IF EXISTS "payload"."_reviews_v_rels" CASCADE;
    DROP TABLE IF EXISTS "payload"."_reviews_v" CASCADE;
    DROP TABLE IF EXISTS "payload"."reviews" CASCADE;

    -- 5. Consent logs, Webhook events, Complaints
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON t.typnamespace = n.oid WHERE n.nspname = 'payload' AND t.typname = 'enum_consent_logs_consent_type') THEN
        CREATE TYPE "payload"."enum_consent_logs_consent_type" AS ENUM ('privacy_policy', 'terms_of_service', 'kyc_biometric', 'everify_check', 'marketing');
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON t.typnamespace = n.oid WHERE n.nspname = 'payload' AND t.typname = 'enum_webhook_events_provider') THEN
        CREATE TYPE "payload"."enum_webhook_events_provider" AS ENUM ('paymongo', 'resend', 'everify', 'supabase');
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON t.typnamespace = n.oid WHERE n.nspname = 'payload' AND t.typname = 'enum_webhook_events_status') THEN
        CREATE TYPE "payload"."enum_webhook_events_status" AS ENUM ('received', 'processed', 'failed', 'ignored');
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON t.typnamespace = n.oid WHERE n.nspname = 'payload' AND t.typname = 'enum_complaints_category') THEN
        CREATE TYPE "payload"."enum_complaints_category" AS ENUM ('fraud', 'harassment', 'misrepresentation', 'privacy_violation', 'payment_dispute', 'other');
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON t.typnamespace = n.oid WHERE n.nspname = 'payload' AND t.typname = 'enum_complaints_status') THEN
        CREATE TYPE "payload"."enum_complaints_status" AS ENUM ('open', 'investigating', 'resolved', 'dismissed');
      END IF;
    END $$;

    CREATE TABLE IF NOT EXISTS "payload"."consent_logs" (
      "id" serial PRIMARY KEY NOT NULL,
      "user_id" integer NOT NULL REFERENCES "payload"."users"("id") ON DELETE CASCADE,
      "consent_type" "payload"."enum_consent_logs_consent_type" NOT NULL,
      "policy_version" varchar DEFAULT '2026-01' NOT NULL,
      "granted" boolean DEFAULT true NOT NULL,
      "ip_address" varchar,
      "user_agent" varchar,
      "consented_at" timestamp(3) with time zone NOT NULL,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "consent_logs_user_idx" ON "payload"."consent_logs" ("user_id");
    CREATE INDEX IF NOT EXISTS "consent_logs_consent_type_idx" ON "payload"."consent_logs" ("consent_type");

    CREATE TABLE IF NOT EXISTS "payload"."webhook_events" (
      "id" serial PRIMARY KEY NOT NULL,
      "provider" "payload"."enum_webhook_events_provider" NOT NULL,
      "event_id" varchar NOT NULL,
      "event_type" varchar NOT NULL,
      "status" "payload"."enum_webhook_events_status" DEFAULT 'received' NOT NULL,
      "payload_hash" varchar,
      "raw_payload" jsonb,
      "error_message" varchar,
      "processed_at" timestamp(3) with time zone,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS "webhook_events_event_id_idx" ON "payload"."webhook_events" ("event_id");
    CREATE INDEX IF NOT EXISTS "webhook_events_provider_idx" ON "payload"."webhook_events" ("provider");
    CREATE INDEX IF NOT EXISTS "webhook_events_event_type_idx" ON "payload"."webhook_events" ("event_type");
    CREATE INDEX IF NOT EXISTS "webhook_events_status_idx" ON "payload"."webhook_events" ("status");

    CREATE TABLE IF NOT EXISTS "payload"."complaints" (
      "id" serial PRIMARY KEY NOT NULL,
      "complainant_id" integer NOT NULL REFERENCES "payload"."users"("id") ON DELETE CASCADE,
      "against_user_id" integer REFERENCES "payload"."users"("id") ON DELETE SET NULL,
      "listing_id" integer REFERENCES "payload"."listings"("id") ON DELETE SET NULL,
      "category" "payload"."enum_complaints_category" NOT NULL,
      "subject" varchar NOT NULL,
      "description" varchar NOT NULL,
      "status" "payload"."enum_complaints_status" DEFAULT 'open' NOT NULL,
      "resolution_notes" varchar,
      "resolved_at" timestamp(3) with time zone,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "complaints_complainant_idx" ON "payload"."complaints" ("complainant_id");
    CREATE INDEX IF NOT EXISTS "complaints_against_user_idx" ON "payload"."complaints" ("against_user_id");
    CREATE INDEX IF NOT EXISTS "complaints_listing_idx" ON "payload"."complaints" ("listing_id");
    CREATE INDEX IF NOT EXISTS "complaints_status_idx" ON "payload"."complaints" ("status");

    ALTER TABLE "payload"."payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "consent_logs_id" integer;
    ALTER TABLE "payload"."payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "webhook_events_id" integer;
    ALTER TABLE "payload"."payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "complaints_id" integer;

    -- 6. Enable Row Level Security on all tables in payload schema & upload_blobs in public
    -- Default-deny for Supabase PostgREST anon/authenticated roles while service/owner connections bypass RLS.
    DO $$
    DECLARE r record;
    BEGIN
      FOR r IN
        SELECT schemaname, tablename
        FROM pg_tables
        WHERE schemaname = 'payload'
           OR (schemaname = 'public' AND tablename = 'upload_blobs')
      LOOP
        EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', r.schemaname, r.tablename);
      END LOOP;
    END $$;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "payload"."payload_locked_documents_rels" DROP COLUMN IF EXISTS "consent_logs_id";
    ALTER TABLE "payload"."payload_locked_documents_rels" DROP COLUMN IF EXISTS "webhook_events_id";
    ALTER TABLE "payload"."payload_locked_documents_rels" DROP COLUMN IF EXISTS "complaints_id";
    DROP TABLE IF EXISTS "payload"."complaints" CASCADE;
    DROP TABLE IF EXISTS "payload"."webhook_events" CASCADE;
    DROP TABLE IF EXISTS "payload"."consent_logs" CASCADE;
    DROP INDEX IF EXISTS "payload"."uniq_doc_hash";
    ALTER TABLE "payload"."verification_submissions" DROP COLUMN IF EXISTS "sha256";
    ALTER TABLE "payload"."listings" DROP CONSTRAINT IF EXISTS "price_range";
    DROP INDEX IF EXISTS "payload"."uniq_title";
    ALTER TABLE "payload"."listings" DROP COLUMN IF EXISTS "expires_at";
    ALTER TABLE "payload"."listings" DROP COLUMN IF EXISTS "title_number";
    ALTER TABLE "payload"."listings" DROP COLUMN IF EXISTS "registry_of_deeds";
  `)
}
