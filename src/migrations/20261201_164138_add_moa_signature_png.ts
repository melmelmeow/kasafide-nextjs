import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload"."users" ADD COLUMN "moa_signature_png" varchar;
  ALTER TABLE "payload"."_users_v" ADD COLUMN "version_moa_signature_png" varchar;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload"."users" DROP COLUMN "moa_signature_png";
  ALTER TABLE "payload"."_users_v" DROP COLUMN "version_moa_signature_png";`)
}
