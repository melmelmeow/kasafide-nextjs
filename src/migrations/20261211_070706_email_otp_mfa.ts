import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "payload"."email_otps" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"user_id" integer NOT NULL,
  	"code_hash" varchar NOT NULL,
  	"pending_token_enc" varchar NOT NULL,
  	"expires_at" timestamp(3) with time zone NOT NULL,
  	"attempts" numeric DEFAULT 0,
  	"consumed_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload"."email_otps_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"admins_id" integer,
  	"users_id" integer
  );
  
  CREATE TABLE "payload"."_email_otps_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_user_id" integer NOT NULL,
  	"version_code_hash" varchar NOT NULL,
  	"version_pending_token_enc" varchar NOT NULL,
  	"version_expires_at" timestamp(3) with time zone NOT NULL,
  	"version_attempts" numeric DEFAULT 0,
  	"version_consumed_at" timestamp(3) with time zone,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload"."_email_otps_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"admins_id" integer,
  	"users_id" integer
  );
  
  ALTER TABLE "payload"."users" ADD COLUMN "mfa_email_enabled" boolean DEFAULT false;
  ALTER TABLE "payload"."_users_v" ADD COLUMN "version_mfa_email_enabled" boolean DEFAULT false;
  ALTER TABLE "payload"."payload_locked_documents_rels" ADD COLUMN "email_otps_id" integer;
  ALTER TABLE "payload"."email_otps" ADD CONSTRAINT "email_otps_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "payload"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload"."email_otps_rels" ADD CONSTRAINT "email_otps_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "payload"."email_otps"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."email_otps_rels" ADD CONSTRAINT "email_otps_rels_admins_fk" FOREIGN KEY ("admins_id") REFERENCES "payload"."admins"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."email_otps_rels" ADD CONSTRAINT "email_otps_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "payload"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."_email_otps_v" ADD CONSTRAINT "_email_otps_v_parent_id_email_otps_id_fk" FOREIGN KEY ("parent_id") REFERENCES "payload"."email_otps"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload"."_email_otps_v" ADD CONSTRAINT "_email_otps_v_version_user_id_users_id_fk" FOREIGN KEY ("version_user_id") REFERENCES "payload"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload"."_email_otps_v_rels" ADD CONSTRAINT "_email_otps_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "payload"."_email_otps_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."_email_otps_v_rels" ADD CONSTRAINT "_email_otps_v_rels_admins_fk" FOREIGN KEY ("admins_id") REFERENCES "payload"."admins"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."_email_otps_v_rels" ADD CONSTRAINT "_email_otps_v_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "payload"."users"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "email_otps_user_idx" ON "payload"."email_otps" USING btree ("user_id");
  CREATE INDEX "email_otps_updated_at_idx" ON "payload"."email_otps" USING btree ("updated_at");
  CREATE INDEX "email_otps_created_at_idx" ON "payload"."email_otps" USING btree ("created_at");
  CREATE INDEX "email_otps_rels_order_idx" ON "payload"."email_otps_rels" USING btree ("order");
  CREATE INDEX "email_otps_rels_parent_idx" ON "payload"."email_otps_rels" USING btree ("parent_id");
  CREATE INDEX "email_otps_rels_path_idx" ON "payload"."email_otps_rels" USING btree ("path");
  CREATE INDEX "email_otps_rels_admins_id_idx" ON "payload"."email_otps_rels" USING btree ("admins_id");
  CREATE INDEX "email_otps_rels_users_id_idx" ON "payload"."email_otps_rels" USING btree ("users_id");
  CREATE INDEX "_email_otps_v_parent_idx" ON "payload"."_email_otps_v" USING btree ("parent_id");
  CREATE INDEX "_email_otps_v_version_version_user_idx" ON "payload"."_email_otps_v" USING btree ("version_user_id");
  CREATE INDEX "_email_otps_v_version_version_updated_at_idx" ON "payload"."_email_otps_v" USING btree ("version_updated_at");
  CREATE INDEX "_email_otps_v_version_version_created_at_idx" ON "payload"."_email_otps_v" USING btree ("version_created_at");
  CREATE INDEX "_email_otps_v_created_at_idx" ON "payload"."_email_otps_v" USING btree ("created_at");
  CREATE INDEX "_email_otps_v_updated_at_idx" ON "payload"."_email_otps_v" USING btree ("updated_at");
  CREATE INDEX "_email_otps_v_rels_order_idx" ON "payload"."_email_otps_v_rels" USING btree ("order");
  CREATE INDEX "_email_otps_v_rels_parent_idx" ON "payload"."_email_otps_v_rels" USING btree ("parent_id");
  CREATE INDEX "_email_otps_v_rels_path_idx" ON "payload"."_email_otps_v_rels" USING btree ("path");
  CREATE INDEX "_email_otps_v_rels_admins_id_idx" ON "payload"."_email_otps_v_rels" USING btree ("admins_id");
  CREATE INDEX "_email_otps_v_rels_users_id_idx" ON "payload"."_email_otps_v_rels" USING btree ("users_id");
  ALTER TABLE "payload"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_email_otps_fk" FOREIGN KEY ("email_otps_id") REFERENCES "payload"."email_otps"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_email_otps_id_idx" ON "payload"."payload_locked_documents_rels" USING btree ("email_otps_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload"."email_otps" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "payload"."email_otps_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "payload"."_email_otps_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "payload"."_email_otps_v_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "payload"."email_otps" CASCADE;
  DROP TABLE "payload"."email_otps_rels" CASCADE;
  DROP TABLE "payload"."_email_otps_v" CASCADE;
  DROP TABLE "payload"."_email_otps_v_rels" CASCADE;
  ALTER TABLE "payload"."payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_email_otps_fk";
  
  DROP INDEX "payload"."payload_locked_documents_rels_email_otps_id_idx";
  ALTER TABLE "payload"."users" DROP COLUMN "mfa_email_enabled";
  ALTER TABLE "payload"."_users_v" DROP COLUMN "version_mfa_email_enabled";
  ALTER TABLE "payload"."payload_locked_documents_rels" DROP COLUMN "email_otps_id";`)
}
