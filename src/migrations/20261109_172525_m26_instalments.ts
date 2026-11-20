import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_enrollments_payment_plan" AS ENUM('full', 'instalments');
  CREATE TYPE "public"."enum_enrollments_balance_status" AS ENUM('on_track', 'overdue', 'paid_off');
  CREATE TYPE "public"."enum_instalments_status" AS ENUM('scheduled', 'paid', 'overdue', 'cancelled');
  ALTER TYPE "public"."enum_payload_jobs_log_task_slug" ADD VALUE 'instalmentSweep';
  ALTER TYPE "public"."enum_payload_jobs_task_slug" ADD VALUE 'instalmentSweep';
  CREATE TABLE "instalments" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"enrollment_id" integer NOT NULL,
  	"number" numeric NOT NULL,
  	"amount_paise" numeric NOT NULL,
  	"due_on" varchar NOT NULL,
  	"status" "enum_instalments_status" DEFAULT 'scheduled' NOT NULL,
  	"payment_id" integer,
  	"paid_at" timestamp(3) with time zone,
  	"reminder_sent_at" timestamp(3) with time zone,
  	"due_reminder_sent_at" timestamp(3) with time zone,
  	"overdue_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "enrollments" ADD COLUMN "payment_plan" "enum_enrollments_payment_plan" DEFAULT 'full' NOT NULL;
  ALTER TABLE "enrollments" ADD COLUMN "balance_status" "enum_enrollments_balance_status";
  ALTER TABLE "payments" ADD COLUMN "instalment_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "instalments_id" integer;
  ALTER TABLE "instalments" ADD CONSTRAINT "instalments_enrollment_id_enrollments_id_fk" FOREIGN KEY ("enrollment_id") REFERENCES "public"."enrollments"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "instalments" ADD CONSTRAINT "instalments_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "instalments_enrollment_idx" ON "instalments" USING btree ("enrollment_id");
  CREATE INDEX "instalments_due_on_idx" ON "instalments" USING btree ("due_on");
  CREATE INDEX "instalments_status_idx" ON "instalments" USING btree ("status");
  CREATE INDEX "instalments_payment_idx" ON "instalments" USING btree ("payment_id");
  CREATE INDEX "instalments_updated_at_idx" ON "instalments" USING btree ("updated_at");
  CREATE INDEX "instalments_created_at_idx" ON "instalments" USING btree ("created_at");
  CREATE UNIQUE INDEX "enrollment_number_idx" ON "instalments" USING btree ("enrollment_id","number");
  ALTER TABLE "payments" ADD CONSTRAINT "payments_instalment_id_instalments_id_fk" FOREIGN KEY ("instalment_id") REFERENCES "public"."instalments"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_instalments_fk" FOREIGN KEY ("instalments_id") REFERENCES "public"."instalments"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "enrollments_balance_status_idx" ON "enrollments" USING btree ("balance_status");
  CREATE INDEX "payments_instalment_idx" ON "payments" USING btree ("instalment_id");
  CREATE INDEX "payload_locked_documents_rels_instalments_id_idx" ON "payload_locked_documents_rels" USING btree ("instalments_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "instalments" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "instalments" CASCADE;
  ALTER TABLE "payments" DROP CONSTRAINT "payments_instalment_id_instalments_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_instalments_fk";
  
  ALTER TABLE "payload_jobs_log" ALTER COLUMN "task_slug" SET DATA TYPE text;
  DROP TYPE "public"."enum_payload_jobs_log_task_slug";
  CREATE TYPE "public"."enum_payload_jobs_log_task_slug" AS ENUM('inline', 'sendEmail', 'expireSeatHolds', 'classReminders', 'supportHousekeeping');
  ALTER TABLE "payload_jobs_log" ALTER COLUMN "task_slug" SET DATA TYPE "public"."enum_payload_jobs_log_task_slug" USING "task_slug"::"public"."enum_payload_jobs_log_task_slug";
  ALTER TABLE "payload_jobs" ALTER COLUMN "task_slug" SET DATA TYPE text;
  DROP TYPE "public"."enum_payload_jobs_task_slug";
  CREATE TYPE "public"."enum_payload_jobs_task_slug" AS ENUM('inline', 'sendEmail', 'expireSeatHolds', 'classReminders', 'supportHousekeeping');
  ALTER TABLE "payload_jobs" ALTER COLUMN "task_slug" SET DATA TYPE "public"."enum_payload_jobs_task_slug" USING "task_slug"::"public"."enum_payload_jobs_task_slug";
  DROP INDEX "enrollments_balance_status_idx";
  DROP INDEX "payments_instalment_idx";
  DROP INDEX "payload_locked_documents_rels_instalments_id_idx";
  ALTER TABLE "enrollments" DROP COLUMN "payment_plan";
  ALTER TABLE "enrollments" DROP COLUMN "balance_status";
  ALTER TABLE "payments" DROP COLUMN "instalment_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "instalments_id";
  DROP TYPE "public"."enum_enrollments_payment_plan";
  DROP TYPE "public"."enum_enrollments_balance_status";
  DROP TYPE "public"."enum_instalments_status";`)
}
