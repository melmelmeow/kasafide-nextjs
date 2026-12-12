import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "payload"."enum_users_theme_preference" AS ENUM('system', 'light', 'dark');
  CREATE TYPE "payload"."enum__users_v_version_theme_preference" AS ENUM('system', 'light', 'dark');
  CREATE TABLE "payload"."renter_preferences" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"user_id" integer NOT NULL,
  	"budget" varchar,
  	"occupants" varchar,
  	"completed_at" timestamp(3) with time zone,
  	"skipped_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload"."renter_preferences_texts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"text" varchar
  );
  
  CREATE TABLE "payload"."renter_preferences_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"admins_id" integer,
  	"users_id" integer
  );
  
  CREATE TABLE "payload"."_renter_preferences_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_user_id" integer NOT NULL,
  	"version_budget" varchar,
  	"version_occupants" varchar,
  	"version_completed_at" timestamp(3) with time zone,
  	"version_skipped_at" timestamp(3) with time zone,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload"."_renter_preferences_v_texts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"text" varchar
  );
  
  CREATE TABLE "payload"."_renter_preferences_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"admins_id" integer,
  	"users_id" integer
  );
  
  ALTER TABLE "payload"."users" ADD COLUMN "theme_preference" "payload"."enum_users_theme_preference" DEFAULT 'system';
  ALTER TABLE "payload"."users" ADD COLUMN "sidebar_open" boolean DEFAULT true;
  ALTER TABLE "payload"."_users_v" ADD COLUMN "version_theme_preference" "payload"."enum__users_v_version_theme_preference" DEFAULT 'system';
  ALTER TABLE "payload"."_users_v" ADD COLUMN "version_sidebar_open" boolean DEFAULT true;
  ALTER TABLE "payload"."payload_locked_documents_rels" ADD COLUMN "renter_preferences_id" integer;
  ALTER TABLE "payload"."renter_preferences" ADD CONSTRAINT "renter_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "payload"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload"."renter_preferences_texts" ADD CONSTRAINT "renter_preferences_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "payload"."renter_preferences"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."renter_preferences_rels" ADD CONSTRAINT "renter_preferences_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "payload"."renter_preferences"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."renter_preferences_rels" ADD CONSTRAINT "renter_preferences_rels_admins_fk" FOREIGN KEY ("admins_id") REFERENCES "payload"."admins"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."renter_preferences_rels" ADD CONSTRAINT "renter_preferences_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "payload"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."_renter_preferences_v" ADD CONSTRAINT "_renter_preferences_v_parent_id_renter_preferences_id_fk" FOREIGN KEY ("parent_id") REFERENCES "payload"."renter_preferences"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload"."_renter_preferences_v" ADD CONSTRAINT "_renter_preferences_v_version_user_id_users_id_fk" FOREIGN KEY ("version_user_id") REFERENCES "payload"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload"."_renter_preferences_v_texts" ADD CONSTRAINT "_renter_preferences_v_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "payload"."_renter_preferences_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."_renter_preferences_v_rels" ADD CONSTRAINT "_renter_preferences_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "payload"."_renter_preferences_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."_renter_preferences_v_rels" ADD CONSTRAINT "_renter_preferences_v_rels_admins_fk" FOREIGN KEY ("admins_id") REFERENCES "payload"."admins"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."_renter_preferences_v_rels" ADD CONSTRAINT "_renter_preferences_v_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "payload"."users"("id") ON DELETE cascade ON UPDATE no action;
  CREATE UNIQUE INDEX "renter_preferences_user_idx" ON "payload"."renter_preferences" USING btree ("user_id");
  CREATE INDEX "renter_preferences_updated_at_idx" ON "payload"."renter_preferences" USING btree ("updated_at");
  CREATE INDEX "renter_preferences_created_at_idx" ON "payload"."renter_preferences" USING btree ("created_at");
  CREATE INDEX "renter_preferences_texts_order_parent" ON "payload"."renter_preferences_texts" USING btree ("order","parent_id");
  CREATE INDEX "renter_preferences_rels_order_idx" ON "payload"."renter_preferences_rels" USING btree ("order");
  CREATE INDEX "renter_preferences_rels_parent_idx" ON "payload"."renter_preferences_rels" USING btree ("parent_id");
  CREATE INDEX "renter_preferences_rels_path_idx" ON "payload"."renter_preferences_rels" USING btree ("path");
  CREATE INDEX "renter_preferences_rels_admins_id_idx" ON "payload"."renter_preferences_rels" USING btree ("admins_id");
  CREATE INDEX "renter_preferences_rels_users_id_idx" ON "payload"."renter_preferences_rels" USING btree ("users_id");
  CREATE INDEX "_renter_preferences_v_parent_idx" ON "payload"."_renter_preferences_v" USING btree ("parent_id");
  CREATE INDEX "_renter_preferences_v_version_version_user_idx" ON "payload"."_renter_preferences_v" USING btree ("version_user_id");
  CREATE INDEX "_renter_preferences_v_version_version_updated_at_idx" ON "payload"."_renter_preferences_v" USING btree ("version_updated_at");
  CREATE INDEX "_renter_preferences_v_version_version_created_at_idx" ON "payload"."_renter_preferences_v" USING btree ("version_created_at");
  CREATE INDEX "_renter_preferences_v_created_at_idx" ON "payload"."_renter_preferences_v" USING btree ("created_at");
  CREATE INDEX "_renter_preferences_v_updated_at_idx" ON "payload"."_renter_preferences_v" USING btree ("updated_at");
  CREATE INDEX "_renter_preferences_v_texts_order_parent" ON "payload"."_renter_preferences_v_texts" USING btree ("order","parent_id");
  CREATE INDEX "_renter_preferences_v_rels_order_idx" ON "payload"."_renter_preferences_v_rels" USING btree ("order");
  CREATE INDEX "_renter_preferences_v_rels_parent_idx" ON "payload"."_renter_preferences_v_rels" USING btree ("parent_id");
  CREATE INDEX "_renter_preferences_v_rels_path_idx" ON "payload"."_renter_preferences_v_rels" USING btree ("path");
  CREATE INDEX "_renter_preferences_v_rels_admins_id_idx" ON "payload"."_renter_preferences_v_rels" USING btree ("admins_id");
  CREATE INDEX "_renter_preferences_v_rels_users_id_idx" ON "payload"."_renter_preferences_v_rels" USING btree ("users_id");
  ALTER TABLE "payload"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_renter_preferences_fk" FOREIGN KEY ("renter_preferences_id") REFERENCES "payload"."renter_preferences"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_renter_preferences_id_idx" ON "payload"."payload_locked_documents_rels" USING btree ("renter_preferences_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload"."renter_preferences" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "payload"."renter_preferences_texts" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "payload"."renter_preferences_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "payload"."_renter_preferences_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "payload"."_renter_preferences_v_texts" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "payload"."_renter_preferences_v_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "payload"."renter_preferences" CASCADE;
  DROP TABLE "payload"."renter_preferences_texts" CASCADE;
  DROP TABLE "payload"."renter_preferences_rels" CASCADE;
  DROP TABLE "payload"."_renter_preferences_v" CASCADE;
  DROP TABLE "payload"."_renter_preferences_v_texts" CASCADE;
  DROP TABLE "payload"."_renter_preferences_v_rels" CASCADE;
  ALTER TABLE "payload"."payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_renter_preferences_fk";
  
  DROP INDEX "payload"."payload_locked_documents_rels_renter_preferences_id_idx";
  ALTER TABLE "payload"."users" DROP COLUMN "theme_preference";
  ALTER TABLE "payload"."users" DROP COLUMN "sidebar_open";
  ALTER TABLE "payload"."_users_v" DROP COLUMN "version_theme_preference";
  ALTER TABLE "payload"."_users_v" DROP COLUMN "version_sidebar_open";
  ALTER TABLE "payload"."payload_locked_documents_rels" DROP COLUMN "renter_preferences_id";
  DROP TYPE "payload"."enum_users_theme_preference";
  DROP TYPE "payload"."enum__users_v_version_theme_preference";`)
}
