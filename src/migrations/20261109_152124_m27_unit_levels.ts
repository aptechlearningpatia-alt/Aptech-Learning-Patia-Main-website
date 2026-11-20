import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_class_units_level" AS ENUM('beginner', 'intermediate', 'advanced');
  ALTER TABLE "class_units" ADD COLUMN "level" "enum_class_units_level";
  CREATE INDEX "class_units_level_idx" ON "class_units" USING btree ("level");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "class_units_level_idx";
  ALTER TABLE "class_units" DROP COLUMN "level";
  DROP TYPE "public"."enum_class_units_level";`)
}
