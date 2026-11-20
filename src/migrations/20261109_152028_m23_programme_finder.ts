import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_courses_finder_goal" AS ENUM('apps', 'data', 'ai', 'cloud');
  CREATE TYPE "public"."enum__courses_v_version_finder_goal" AS ENUM('apps', 'data', 'ai', 'cloud');
  CREATE TYPE "public"."enum_inquiries_finder_who" AS ENUM('college', 'graduate', 'working', 'job_seeking');
  CREATE TYPE "public"."enum_inquiries_finder_goal" AS ENUM('apps', 'data', 'ai', 'cloud');
  CREATE TYPE "public"."enum_inquiries_finder_experience" AS ENUM('none', 'some', 'in_field');
  CREATE TYPE "public"."enum_inquiries_finder_schedule" AS ENUM('weekday', 'weekend', 'fast_track');
  CREATE TYPE "public"."enum_inquiries_finder_level" AS ENUM('beginner', 'intermediate', 'advanced');
  CREATE TYPE "public"."enum_inquiries_finder_batch_type" AS ENUM('weekday', 'weekend', 'fast_track');
  ALTER TYPE "public"."enum_inquiries_type" ADD VALUE 'finder_plan';
  ALTER TYPE "public"."enum_analytics_events_name" ADD VALUE 'finder_started';
  ALTER TYPE "public"."enum_analytics_events_name" ADD VALUE 'finder_completed';
  ALTER TABLE "inquiries" ALTER COLUMN "email" DROP NOT NULL;
  ALTER TABLE "courses" ADD COLUMN "finder_goal" "enum_courses_finder_goal";
  ALTER TABLE "_courses_v" ADD COLUMN "version_finder_goal" "enum__courses_v_version_finder_goal";
  ALTER TABLE "inquiries" ADD COLUMN "finder_who" "enum_inquiries_finder_who";
  ALTER TABLE "inquiries" ADD COLUMN "finder_goal" "enum_inquiries_finder_goal";
  ALTER TABLE "inquiries" ADD COLUMN "finder_experience" "enum_inquiries_finder_experience";
  ALTER TABLE "inquiries" ADD COLUMN "finder_schedule" "enum_inquiries_finder_schedule";
  ALTER TABLE "inquiries" ADD COLUMN "finder_level" "enum_inquiries_finder_level";
  ALTER TABLE "inquiries" ADD COLUMN "finder_batch_type" "enum_inquiries_finder_batch_type";
  ALTER TABLE "inquiries" ADD COLUMN "finder_corrected_at" timestamp(3) with time zone;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "inquiries" ALTER COLUMN "type" SET DATA TYPE text;
  ALTER TABLE "inquiries" ALTER COLUMN "type" SET DEFAULT 'question'::text;
  DROP TYPE "public"."enum_inquiries_type";
  CREATE TYPE "public"."enum_inquiries_type" AS ENUM('question', 'callback', 'waitlist', 'notify', 'mock_interview', 'resume_review', 'roadmap', 'offline_payment');
  ALTER TABLE "inquiries" ALTER COLUMN "type" SET DEFAULT 'question'::"public"."enum_inquiries_type";
  ALTER TABLE "inquiries" ALTER COLUMN "type" SET DATA TYPE "public"."enum_inquiries_type" USING "type"::"public"."enum_inquiries_type";
  ALTER TABLE "analytics_events" ALTER COLUMN "name" SET DATA TYPE text;
  DROP TYPE "public"."enum_analytics_events_name";
  CREATE TYPE "public"."enum_analytics_events_name" AS ENUM('course_view', 'inquiry_submitted', 'demo_booked', 'enroll_started', 'payment_succeeded', 'payment_failed', 'account_created');
  ALTER TABLE "analytics_events" ALTER COLUMN "name" SET DATA TYPE "public"."enum_analytics_events_name" USING "name"::"public"."enum_analytics_events_name";
  ALTER TABLE "inquiries" ALTER COLUMN "email" SET NOT NULL;
  ALTER TABLE "courses" DROP COLUMN "finder_goal";
  ALTER TABLE "_courses_v" DROP COLUMN "version_finder_goal";
  ALTER TABLE "inquiries" DROP COLUMN "finder_who";
  ALTER TABLE "inquiries" DROP COLUMN "finder_goal";
  ALTER TABLE "inquiries" DROP COLUMN "finder_experience";
  ALTER TABLE "inquiries" DROP COLUMN "finder_schedule";
  ALTER TABLE "inquiries" DROP COLUMN "finder_level";
  ALTER TABLE "inquiries" DROP COLUMN "finder_batch_type";
  ALTER TABLE "inquiries" DROP COLUMN "finder_corrected_at";
  DROP TYPE "public"."enum_courses_finder_goal";
  DROP TYPE "public"."enum__courses_v_version_finder_goal";
  DROP TYPE "public"."enum_inquiries_finder_who";
  DROP TYPE "public"."enum_inquiries_finder_goal";
  DROP TYPE "public"."enum_inquiries_finder_experience";
  DROP TYPE "public"."enum_inquiries_finder_schedule";
  DROP TYPE "public"."enum_inquiries_finder_level";
  DROP TYPE "public"."enum_inquiries_finder_batch_type";`)
}
