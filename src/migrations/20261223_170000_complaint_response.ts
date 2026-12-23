import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "payload"."complaints" ADD COLUMN IF NOT EXISTS "response" varchar;
    ALTER TABLE "payload"."complaints" ADD COLUMN IF NOT EXISTS "responded_at" timestamp(3) with time zone;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "payload"."complaints" DROP COLUMN IF EXISTS "response";
    ALTER TABLE "payload"."complaints" DROP COLUMN IF EXISTS "responded_at";
  `)
}
