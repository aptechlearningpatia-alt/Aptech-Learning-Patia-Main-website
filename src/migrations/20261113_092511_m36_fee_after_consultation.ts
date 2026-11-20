import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_enrollments_fee_status" AS ENUM('awaiting_fee', 'awaiting_plan', 'awaiting_first', 'paying');
  ALTER TYPE "public"."enum_inquiries_type" ADD VALUE 'class_visit';
  ALTER TABLE "enrollments" ADD COLUMN "fee_status" "enum_enrollments_fee_status";
  ALTER TABLE "enrollments" ADD COLUMN "agreed_fee_paise" numeric;
  ALTER TABLE "enrollments" ADD COLUMN "fee_grace_until" varchar;
  CREATE INDEX "enrollments_fee_status_idx" ON "enrollments" USING btree ("fee_status");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "inquiries" ALTER COLUMN "type" SET DATA TYPE text;
  ALTER TABLE "inquiries" ALTER COLUMN "type" SET DEFAULT 'question'::text;
  DROP TYPE "public"."enum_inquiries_type";
  CREATE TYPE "public"."enum_inquiries_type" AS ENUM('question', 'callback', 'waitlist', 'notify', 'mock_interview', 'resume_review', 'roadmap', 'offline_payment', 'finder_plan');
  ALTER TABLE "inquiries" ALTER COLUMN "type" SET DEFAULT 'question'::"public"."enum_inquiries_type";
  ALTER TABLE "inquiries" ALTER COLUMN "type" SET DATA TYPE "public"."enum_inquiries_type" USING "type"::"public"."enum_inquiries_type";
  DROP INDEX "enrollments_fee_status_idx";
  ALTER TABLE "enrollments" DROP COLUMN "fee_status";
  ALTER TABLE "enrollments" DROP COLUMN "agreed_fee_paise";
  ALTER TABLE "enrollments" DROP COLUMN "fee_grace_until";
  DROP TYPE "public"."enum_enrollments_fee_status";`)
}
