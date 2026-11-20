import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_inquiries_current_status" AS ENUM('working_professional', 'working_it', 'graduate', 'student');
  CREATE TYPE "public"."enum_inquiries_preferred_time" AS ENUM('morning', 'afternoon', 'evening');
  ALTER TABLE "inquiries" ADD COLUMN "current_status" "enum_inquiries_current_status";
  ALTER TABLE "inquiries" ADD COLUMN "preferred_time" "enum_inquiries_preferred_time";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "inquiries" DROP COLUMN "current_status";
  ALTER TABLE "inquiries" DROP COLUMN "preferred_time";
  DROP TYPE "public"."enum_inquiries_current_status";
  DROP TYPE "public"."enum_inquiries_preferred_time";`)
}
