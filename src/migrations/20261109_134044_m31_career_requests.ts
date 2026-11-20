import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_inquiries_interview_round" AS ENUM('technical', 'hr', 'either');
  ALTER TYPE "public"."enum_inquiries_type" ADD VALUE 'mock_interview' BEFORE 'offline_payment';
  ALTER TYPE "public"."enum_inquiries_type" ADD VALUE 'resume_review' BEFORE 'offline_payment';
  ALTER TABLE "inquiries" ADD COLUMN "target_role" varchar;
  ALTER TABLE "inquiries" ADD COLUMN "interview_round" "enum_inquiries_interview_round";
  ALTER TABLE "inquiries" ADD COLUMN "resume_url" varchar;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "inquiries" ALTER COLUMN "type" SET DATA TYPE text;
  ALTER TABLE "inquiries" ALTER COLUMN "type" SET DEFAULT 'question'::text;
  DROP TYPE "public"."enum_inquiries_type";
  CREATE TYPE "public"."enum_inquiries_type" AS ENUM('question', 'callback', 'waitlist', 'notify', 'offline_payment');
  ALTER TABLE "inquiries" ALTER COLUMN "type" SET DEFAULT 'question'::"public"."enum_inquiries_type";
  ALTER TABLE "inquiries" ALTER COLUMN "type" SET DATA TYPE "public"."enum_inquiries_type" USING "type"::"public"."enum_inquiries_type";
  ALTER TABLE "inquiries" DROP COLUMN "target_role";
  ALTER TABLE "inquiries" DROP COLUMN "interview_round";
  ALTER TABLE "inquiries" DROP COLUMN "resume_url";
  DROP TYPE "public"."enum_inquiries_interview_round";`)
}
