import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_class_units_answer_format" AS ENUM('text', 'link', 'text_and_link');
  CREATE TYPE "public"."enum_class_units_completion" AS ENUM('submission', 'acceptance');
  CREATE TYPE "public"."enum_class_units_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_practice_submissions_status" AS ENUM('draft', 'submitted', 'accepted', 'changes_requested');
  CREATE TYPE "public"."enum_practice_submissions_completion_override" AS ENUM('complete', 'incomplete');
  CREATE TABLE "class_units_questions" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"prompt" varchar NOT NULL,
  	"example" varchar
  );
  
  CREATE TABLE "class_units" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"course_id" integer NOT NULL,
  	"class_number" numeric NOT NULL,
  	"title" varchar NOT NULL,
  	"notes" jsonb,
  	"answer_format" "enum_class_units_answer_format" DEFAULT 'text' NOT NULL,
  	"required" boolean DEFAULT true,
  	"completion" "enum_class_units_completion" DEFAULT 'submission' NOT NULL,
  	"due_days" numeric,
  	"sort_order" numeric DEFAULT 0,
  	"status" "enum_class_units_status" DEFAULT 'draft' NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "practice_submissions_answers" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"question" varchar NOT NULL,
  	"answer" varchar
  );
  
  CREATE TABLE "practice_submissions" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"unit_id" integer NOT NULL,
  	"learner_id" integer NOT NULL,
  	"batch_id" integer NOT NULL,
  	"course_id" integer NOT NULL,
  	"link" varchar,
  	"status" "enum_practice_submissions_status" DEFAULT 'draft' NOT NULL,
  	"first_submitted_at" timestamp(3) with time zone,
  	"submitted_at" timestamp(3) with time zone,
  	"late" boolean DEFAULT false,
  	"reviewer_id" integer,
  	"reviewed_at" timestamp(3) with time zone,
  	"feedback" varchar,
  	"completion_override" "enum_practice_submissions_completion_override",
  	"completion_note" varchar,
  	"corrected_by_id" integer,
  	"corrected_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "class_units_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "practice_submissions_id" integer;
  ALTER TABLE "class_units_questions" ADD CONSTRAINT "class_units_questions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."class_units"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "class_units" ADD CONSTRAINT "class_units_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "practice_submissions_answers" ADD CONSTRAINT "practice_submissions_answers_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."practice_submissions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "practice_submissions" ADD CONSTRAINT "practice_submissions_unit_id_class_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."class_units"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "practice_submissions" ADD CONSTRAINT "practice_submissions_learner_id_users_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "practice_submissions" ADD CONSTRAINT "practice_submissions_batch_id_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."batches"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "practice_submissions" ADD CONSTRAINT "practice_submissions_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "practice_submissions" ADD CONSTRAINT "practice_submissions_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "practice_submissions" ADD CONSTRAINT "practice_submissions_corrected_by_id_users_id_fk" FOREIGN KEY ("corrected_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "class_units_questions_order_idx" ON "class_units_questions" USING btree ("_order");
  CREATE INDEX "class_units_questions_parent_id_idx" ON "class_units_questions" USING btree ("_parent_id");
  CREATE INDEX "class_units_course_idx" ON "class_units" USING btree ("course_id");
  CREATE INDEX "class_units_updated_at_idx" ON "class_units" USING btree ("updated_at");
  CREATE INDEX "class_units_created_at_idx" ON "class_units" USING btree ("created_at");
  CREATE INDEX "practice_submissions_answers_order_idx" ON "practice_submissions_answers" USING btree ("_order");
  CREATE INDEX "practice_submissions_answers_parent_id_idx" ON "practice_submissions_answers" USING btree ("_parent_id");
  CREATE INDEX "practice_submissions_unit_idx" ON "practice_submissions" USING btree ("unit_id");
  CREATE INDEX "practice_submissions_learner_idx" ON "practice_submissions" USING btree ("learner_id");
  CREATE INDEX "practice_submissions_batch_idx" ON "practice_submissions" USING btree ("batch_id");
  CREATE INDEX "practice_submissions_course_idx" ON "practice_submissions" USING btree ("course_id");
  CREATE INDEX "practice_submissions_status_idx" ON "practice_submissions" USING btree ("status");
  CREATE INDEX "practice_submissions_submitted_at_idx" ON "practice_submissions" USING btree ("submitted_at");
  CREATE INDEX "practice_submissions_reviewer_idx" ON "practice_submissions" USING btree ("reviewer_id");
  CREATE INDEX "practice_submissions_corrected_by_idx" ON "practice_submissions" USING btree ("corrected_by_id");
  CREATE INDEX "practice_submissions_updated_at_idx" ON "practice_submissions" USING btree ("updated_at");
  CREATE INDEX "practice_submissions_created_at_idx" ON "practice_submissions" USING btree ("created_at");
  CREATE UNIQUE INDEX "unit_learner_batch_idx" ON "practice_submissions" USING btree ("unit_id","learner_id","batch_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_class_units_fk" FOREIGN KEY ("class_units_id") REFERENCES "public"."class_units"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_practice_submissions_fk" FOREIGN KEY ("practice_submissions_id") REFERENCES "public"."practice_submissions"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_class_units_id_idx" ON "payload_locked_documents_rels" USING btree ("class_units_id");
  CREATE INDEX "payload_locked_documents_rels_practice_submissions_id_idx" ON "payload_locked_documents_rels" USING btree ("practice_submissions_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "class_units_questions" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "class_units" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "practice_submissions_answers" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "practice_submissions" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "class_units_questions" CASCADE;
  DROP TABLE "class_units" CASCADE;
  DROP TABLE "practice_submissions_answers" CASCADE;
  DROP TABLE "practice_submissions" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_class_units_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_practice_submissions_fk";
  
  DROP INDEX "payload_locked_documents_rels_class_units_id_idx";
  DROP INDEX "payload_locked_documents_rels_practice_submissions_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "class_units_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "practice_submissions_id";
  DROP TYPE "public"."enum_class_units_answer_format";
  DROP TYPE "public"."enum_class_units_completion";
  DROP TYPE "public"."enum_class_units_status";
  DROP TYPE "public"."enum_practice_submissions_status";
  DROP TYPE "public"."enum_practice_submissions_completion_override";`)
}
