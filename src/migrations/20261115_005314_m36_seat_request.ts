import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_inquiries_type" ADD VALUE 'seat_request';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "inquiries" ALTER COLUMN "type" SET DATA TYPE text;
  ALTER TABLE "inquiries" ALTER COLUMN "type" SET DEFAULT 'question'::text;
  DROP TYPE "public"."enum_inquiries_type";
  CREATE TYPE "public"."enum_inquiries_type" AS ENUM('question', 'callback', 'waitlist', 'notify', 'mock_interview', 'resume_review', 'roadmap', 'offline_payment', 'finder_plan', 'class_visit');
  ALTER TABLE "inquiries" ALTER COLUMN "type" SET DEFAULT 'question'::"public"."enum_inquiries_type";
  ALTER TABLE "inquiries" ALTER COLUMN "type" SET DATA TYPE "public"."enum_inquiries_type" USING "type"::"public"."enum_inquiries_type";`)
}
