import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_career_tests_questions_kind" AS ENUM('mcq', 'written');
  CREATE TYPE "public"."enum_career_tests_bands_level" AS ENUM('beginner', 'intermediate', 'advanced');
  CREATE TYPE "public"."enum_career_tests_status" AS ENUM('draft', 'published', 'closed');
  CREATE TYPE "public"."enum_career_test_attempts_status" AS ENUM('in_progress', 'awaiting_review', 'scored');
  CREATE TYPE "public"."enum_career_test_attempts_recommended_level" AS ENUM('beginner', 'intermediate', 'advanced');
  CREATE TYPE "public"."enum_career_test_attempts_level_set_by" AS ENUM('auto', 'staff');
  CREATE TYPE "public"."enum_career_test_attempts_readiness" AS ENUM('ready', 'not_yet');
  ALTER TYPE "public"."enum_analytics_events_name" ADD VALUE 'evaluation_started';
  ALTER TYPE "public"."enum_analytics_events_name" ADD VALUE 'evaluation_submitted';
  CREATE TABLE "career_tests_questions_options" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"text" varchar,
  	"correct" boolean DEFAULT false
  );
  
  CREATE TABLE "career_tests_questions" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"kind" "enum_career_tests_questions_kind" DEFAULT 'mcq' NOT NULL,
  	"points" numeric DEFAULT 1 NOT NULL,
  	"prompt" varchar NOT NULL,
  	"guidance" varchar
  );
  
  CREATE TABLE "career_tests_bands" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"from_percent" numeric NOT NULL,
  	"level" "enum_career_tests_bands_level" NOT NULL
  );
  
  CREATE TABLE "career_tests" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar NOT NULL,
  	"slug" varchar,
  	"programme_id" integer NOT NULL,
  	"role" varchar NOT NULL,
  	"summary" varchar NOT NULL,
  	"duration_minutes" numeric DEFAULT 30 NOT NULL,
  	"status" "enum_career_tests_status" DEFAULT 'draft' NOT NULL,
  	"opportunity_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "career_test_attempts_answers" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"question" varchar NOT NULL,
  	"choice" varchar,
  	"text" varchar
  );
  
  CREATE TABLE "career_test_attempts_written_marks" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"question" varchar NOT NULL,
  	"marks" numeric NOT NULL
  );
  
  CREATE TABLE "career_test_attempts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"reference" varchar NOT NULL,
  	"test_id" integer NOT NULL,
  	"user_id" integer,
  	"status" "enum_career_test_attempts_status" DEFAULT 'in_progress' NOT NULL,
  	"started_at" timestamp(3) with time zone NOT NULL,
  	"deadline" timestamp(3) with time zone NOT NULL,
  	"submitted_at" timestamp(3) with time zone,
  	"mcq_score" numeric DEFAULT 0,
  	"max_score" numeric NOT NULL,
  	"total_score" numeric,
  	"percent" numeric,
  	"recommended_level" "enum_career_test_attempts_recommended_level",
  	"level_set_by" "enum_career_test_attempts_level_set_by",
  	"readiness" "enum_career_test_attempts_readiness",
  	"readiness_note" varchar,
  	"shortlisted" boolean DEFAULT false,
  	"shortlisted_at" timestamp(3) with time zone,
  	"staff_note" varchar,
  	"reviewed_by_id" integer,
  	"reviewed_at" timestamp(3) with time zone,
  	"claimed_at" timestamp(3) with time zone,
  	"claim_token_hash" varchar,
  	"ip_hash" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "career_tests_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "career_test_attempts_id" integer;
  ALTER TABLE "career_tests_questions_options" ADD CONSTRAINT "career_tests_questions_options_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."career_tests_questions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "career_tests_questions" ADD CONSTRAINT "career_tests_questions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."career_tests"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "career_tests_bands" ADD CONSTRAINT "career_tests_bands_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."career_tests"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "career_tests" ADD CONSTRAINT "career_tests_programme_id_courses_id_fk" FOREIGN KEY ("programme_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "career_tests" ADD CONSTRAINT "career_tests_opportunity_id_opportunities_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."opportunities"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "career_test_attempts_answers" ADD CONSTRAINT "career_test_attempts_answers_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."career_test_attempts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "career_test_attempts_written_marks" ADD CONSTRAINT "career_test_attempts_written_marks_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."career_test_attempts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "career_test_attempts" ADD CONSTRAINT "career_test_attempts_test_id_career_tests_id_fk" FOREIGN KEY ("test_id") REFERENCES "public"."career_tests"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "career_test_attempts" ADD CONSTRAINT "career_test_attempts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "career_test_attempts" ADD CONSTRAINT "career_test_attempts_reviewed_by_id_users_id_fk" FOREIGN KEY ("reviewed_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "career_tests_questions_options_order_idx" ON "career_tests_questions_options" USING btree ("_order");
  CREATE INDEX "career_tests_questions_options_parent_id_idx" ON "career_tests_questions_options" USING btree ("_parent_id");
  CREATE INDEX "career_tests_questions_order_idx" ON "career_tests_questions" USING btree ("_order");
  CREATE INDEX "career_tests_questions_parent_id_idx" ON "career_tests_questions" USING btree ("_parent_id");
  CREATE INDEX "career_tests_bands_order_idx" ON "career_tests_bands" USING btree ("_order");
  CREATE INDEX "career_tests_bands_parent_id_idx" ON "career_tests_bands" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "career_tests_slug_idx" ON "career_tests" USING btree ("slug");
  CREATE INDEX "career_tests_programme_idx" ON "career_tests" USING btree ("programme_id");
  CREATE INDEX "career_tests_status_idx" ON "career_tests" USING btree ("status");
  CREATE INDEX "career_tests_opportunity_idx" ON "career_tests" USING btree ("opportunity_id");
  CREATE INDEX "career_tests_updated_at_idx" ON "career_tests" USING btree ("updated_at");
  CREATE INDEX "career_tests_created_at_idx" ON "career_tests" USING btree ("created_at");
  CREATE INDEX "career_test_attempts_answers_order_idx" ON "career_test_attempts_answers" USING btree ("_order");
  CREATE INDEX "career_test_attempts_answers_parent_id_idx" ON "career_test_attempts_answers" USING btree ("_parent_id");
  CREATE INDEX "career_test_attempts_written_marks_order_idx" ON "career_test_attempts_written_marks" USING btree ("_order");
  CREATE INDEX "career_test_attempts_written_marks_parent_id_idx" ON "career_test_attempts_written_marks" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "career_test_attempts_reference_idx" ON "career_test_attempts" USING btree ("reference");
  CREATE INDEX "career_test_attempts_test_idx" ON "career_test_attempts" USING btree ("test_id");
  CREATE INDEX "career_test_attempts_user_idx" ON "career_test_attempts" USING btree ("user_id");
  CREATE INDEX "career_test_attempts_status_idx" ON "career_test_attempts" USING btree ("status");
  CREATE INDEX "career_test_attempts_submitted_at_idx" ON "career_test_attempts" USING btree ("submitted_at");
  CREATE INDEX "career_test_attempts_total_score_idx" ON "career_test_attempts" USING btree ("total_score");
  CREATE INDEX "career_test_attempts_percent_idx" ON "career_test_attempts" USING btree ("percent");
  CREATE INDEX "career_test_attempts_shortlisted_idx" ON "career_test_attempts" USING btree ("shortlisted");
  CREATE INDEX "career_test_attempts_reviewed_by_idx" ON "career_test_attempts" USING btree ("reviewed_by_id");
  CREATE INDEX "career_test_attempts_ip_hash_idx" ON "career_test_attempts" USING btree ("ip_hash");
  CREATE INDEX "career_test_attempts_updated_at_idx" ON "career_test_attempts" USING btree ("updated_at");
  CREATE INDEX "career_test_attempts_created_at_idx" ON "career_test_attempts" USING btree ("created_at");
  CREATE UNIQUE INDEX "test_user_idx" ON "career_test_attempts" USING btree ("test_id","user_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_career_tests_fk" FOREIGN KEY ("career_tests_id") REFERENCES "public"."career_tests"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_career_test_attempts_fk" FOREIGN KEY ("career_test_attempts_id") REFERENCES "public"."career_test_attempts"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_career_tests_id_idx" ON "payload_locked_documents_rels" USING btree ("career_tests_id");
  CREATE INDEX "payload_locked_documents_rels_career_test_attempts_id_idx" ON "payload_locked_documents_rels" USING btree ("career_test_attempts_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "career_tests_questions_options" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "career_tests_questions" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "career_tests_bands" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "career_tests" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "career_test_attempts_answers" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "career_test_attempts_written_marks" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "career_test_attempts" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "career_tests_questions_options" CASCADE;
  DROP TABLE "career_tests_questions" CASCADE;
  DROP TABLE "career_tests_bands" CASCADE;
  DROP TABLE "career_tests" CASCADE;
  DROP TABLE "career_test_attempts_answers" CASCADE;
  DROP TABLE "career_test_attempts_written_marks" CASCADE;
  DROP TABLE "career_test_attempts" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_career_tests_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_career_test_attempts_fk";
  
  ALTER TABLE "analytics_events" ALTER COLUMN "name" SET DATA TYPE text;
  DROP TYPE "public"."enum_analytics_events_name";
  CREATE TYPE "public"."enum_analytics_events_name" AS ENUM('course_view', 'inquiry_submitted', 'demo_booked', 'enroll_started', 'payment_succeeded', 'payment_failed', 'account_created', 'finder_started', 'finder_completed');
  ALTER TABLE "analytics_events" ALTER COLUMN "name" SET DATA TYPE "public"."enum_analytics_events_name" USING "name"::"public"."enum_analytics_events_name";
  DROP INDEX "payload_locked_documents_rels_career_tests_id_idx";
  DROP INDEX "payload_locked_documents_rels_career_test_attempts_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "career_tests_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "career_test_attempts_id";
  DROP TYPE "public"."enum_career_tests_questions_kind";
  DROP TYPE "public"."enum_career_tests_bands_level";
  DROP TYPE "public"."enum_career_tests_status";
  DROP TYPE "public"."enum_career_test_attempts_status";
  DROP TYPE "public"."enum_career_test_attempts_recommended_level";
  DROP TYPE "public"."enum_career_test_attempts_level_set_by";
  DROP TYPE "public"."enum_career_test_attempts_readiness";`)
}
