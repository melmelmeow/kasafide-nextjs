import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload"."users" ADD COLUMN "date_of_birth" timestamp(3) with time zone;
  ALTER TABLE "payload"."users" ADD COLUMN "email_verified" boolean DEFAULT true;
  ALTER TABLE "payload"."_users_v" ADD COLUMN "version_date_of_birth" timestamp(3) with time zone;
  ALTER TABLE "payload"."_users_v" ADD COLUMN "version_email_verified" boolean DEFAULT true;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload"."users" DROP COLUMN "date_of_birth";
  ALTER TABLE "payload"."users" DROP COLUMN "email_verified";
  ALTER TABLE "payload"."_users_v" DROP COLUMN "version_date_of_birth";
  ALTER TABLE "payload"."_users_v" DROP COLUMN "version_email_verified";`)
}
