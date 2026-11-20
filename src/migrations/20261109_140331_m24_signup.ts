import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_analytics_events_name" ADD VALUE 'account_created';
  ALTER TABLE "users" ADD COLUMN "programme_interest_id" integer;
  ALTER TABLE "users" ADD CONSTRAINT "users_programme_interest_id_courses_id_fk" FOREIGN KEY ("programme_interest_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "users_programme_interest_idx" ON "users" USING btree ("programme_interest_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "users" DROP CONSTRAINT "users_programme_interest_id_courses_id_fk";
  
  ALTER TABLE "analytics_events" ALTER COLUMN "name" SET DATA TYPE text;
  DROP TYPE "public"."enum_analytics_events_name";
  CREATE TYPE "public"."enum_analytics_events_name" AS ENUM('course_view', 'inquiry_submitted', 'demo_booked', 'enroll_started', 'payment_succeeded', 'payment_failed');
  ALTER TABLE "analytics_events" ALTER COLUMN "name" SET DATA TYPE "public"."enum_analytics_events_name" USING "name"::"public"."enum_analytics_events_name";
  DROP INDEX "users_programme_interest_idx";
  ALTER TABLE "users" DROP COLUMN "programme_interest_id";`)
}
