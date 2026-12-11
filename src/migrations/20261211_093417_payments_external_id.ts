import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload"."payments" ADD COLUMN "external_id" varchar;
  ALTER TABLE "payload"."_payments_v" ADD COLUMN "version_external_id" varchar;
  CREATE INDEX "payments_external_id_idx" ON "payload"."payments" USING btree ("external_id");
  CREATE INDEX "_payments_v_version_version_external_id_idx" ON "payload"."_payments_v" USING btree ("version_external_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "payload"."payments_external_id_idx";
  DROP INDEX "payload"."_payments_v_version_version_external_id_idx";
  ALTER TABLE "payload"."payments" DROP COLUMN "external_id";
  ALTER TABLE "payload"."_payments_v" DROP COLUMN "version_external_id";`)
}
