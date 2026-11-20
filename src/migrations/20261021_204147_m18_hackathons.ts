import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_hackathons_difficulty" AS ENUM('beginner', 'intermediate', 'advanced');
  CREATE TYPE "public"."enum_hackathons_eligibility" AS ENUM('all_students', 'courses', 'batches');
  CREATE TYPE "public"."enum_hackathons_answer_format" AS ENUM('text', 'link', 'text_and_link');
  CREATE TYPE "public"."enum_hackathons_status" AS ENUM('draft', 'published', 'closed');
  CREATE TYPE "public"."enum_hackathon_entries_status" AS ENUM('joined', 'draft', 'submitted', 'reviewed');
  CREATE TABLE "hackathons_criteria" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"weight" numeric NOT NULL,
  	"description" varchar
  );
  
  CREATE TABLE "hackathons_questions" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"prompt" varchar NOT NULL,
  	"example" varchar,
  	"deliverable" varchar,
  	"reference_url" varchar
  );
  
  CREATE TABLE "hackathons" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar NOT NULL,
  	"slug" varchar,
  	"topic" varchar NOT NULL,
  	"difficulty" "enum_hackathons_difficulty" DEFAULT 'beginner' NOT NULL,
  	"summary" varchar NOT NULL,
  	"opens_at" timestamp(3) with time zone NOT NULL,
  	"closes_at" timestamp(3) with time zone NOT NULL,
  	"timezone" varchar DEFAULT 'Asia/Kolkata' NOT NULL,
  	"eligibility" "enum_hackathons_eligibility" DEFAULT 'all_students' NOT NULL,
  	"task" jsonb NOT NULL,
  	"allowed_tools" varchar,
  	"assistance_policy" varchar NOT NULL,
  	"answer_format" "enum_hackathons_answer_format" DEFAULT 'text_and_link' NOT NULL,
  	"allow_resubmission" boolean DEFAULT true,
  	"tie_break" varchar NOT NULL,
  	"recognition" varchar,
  	"questions_note" varchar,
  	"status" "enum_hackathons_status" DEFAULT 'draft' NOT NULL,
  	"results_published_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "hackathons_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"courses_id" integer,
  	"batches_id" integer,
  	"users_id" integer
  );
  
  CREATE TABLE "hackathon_entries_answers" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"question" varchar NOT NULL,
  	"answer" varchar
  );
  
  CREATE TABLE "hackathon_entries_scores" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"criterion" varchar NOT NULL,
  	"score" numeric NOT NULL
  );
  
  CREATE TABLE "hackathon_entries" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"hackathon_id" integer NOT NULL,
  	"learner_id" integer NOT NULL,
  	"course_id" integer,
  	"status" "enum_hackathon_entries_status" DEFAULT 'joined' NOT NULL,
  	"link" varchar,
  	"show_name" boolean DEFAULT false,
  	"joined_at" timestamp(3) with time zone,
  	"first_submitted_at" timestamp(3) with time zone,
  	"submitted_at" timestamp(3) with time zone,
  	"submission_count" numeric DEFAULT 0,
  	"total_score" numeric,
  	"feedback" varchar,
  	"reviewer_id" integer,
  	"reviewed_at" timestamp(3) with time zone,
  	"rank" numeric,
  	"award" varchar,
  	"public_summary" varchar,
  	"result_correction_note" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "hackathons_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "hackathon_entries_id" integer;
  ALTER TABLE "hackathons_criteria" ADD CONSTRAINT "hackathons_criteria_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."hackathons"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "hackathons_questions" ADD CONSTRAINT "hackathons_questions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."hackathons"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "hackathons_rels" ADD CONSTRAINT "hackathons_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."hackathons"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "hackathons_rels" ADD CONSTRAINT "hackathons_rels_courses_fk" FOREIGN KEY ("courses_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "hackathons_rels" ADD CONSTRAINT "hackathons_rels_batches_fk" FOREIGN KEY ("batches_id") REFERENCES "public"."batches"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "hackathons_rels" ADD CONSTRAINT "hackathons_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "hackathon_entries_answers" ADD CONSTRAINT "hackathon_entries_answers_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."hackathon_entries"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "hackathon_entries_scores" ADD CONSTRAINT "hackathon_entries_scores_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."hackathon_entries"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "hackathon_entries" ADD CONSTRAINT "hackathon_entries_hackathon_id_hackathons_id_fk" FOREIGN KEY ("hackathon_id") REFERENCES "public"."hackathons"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "hackathon_entries" ADD CONSTRAINT "hackathon_entries_learner_id_users_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "hackathon_entries" ADD CONSTRAINT "hackathon_entries_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "hackathon_entries" ADD CONSTRAINT "hackathon_entries_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "hackathons_criteria_order_idx" ON "hackathons_criteria" USING btree ("_order");
  CREATE INDEX "hackathons_criteria_parent_id_idx" ON "hackathons_criteria" USING btree ("_parent_id");
  CREATE INDEX "hackathons_questions_order_idx" ON "hackathons_questions" USING btree ("_order");
  CREATE INDEX "hackathons_questions_parent_id_idx" ON "hackathons_questions" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "hackathons_slug_idx" ON "hackathons" USING btree ("slug");
  CREATE INDEX "hackathons_updated_at_idx" ON "hackathons" USING btree ("updated_at");
  CREATE INDEX "hackathons_created_at_idx" ON "hackathons" USING btree ("created_at");
  CREATE INDEX "hackathons_rels_order_idx" ON "hackathons_rels" USING btree ("order");
  CREATE INDEX "hackathons_rels_parent_idx" ON "hackathons_rels" USING btree ("parent_id");
  CREATE INDEX "hackathons_rels_path_idx" ON "hackathons_rels" USING btree ("path");
  CREATE INDEX "hackathons_rels_courses_id_idx" ON "hackathons_rels" USING btree ("courses_id");
  CREATE INDEX "hackathons_rels_batches_id_idx" ON "hackathons_rels" USING btree ("batches_id");
  CREATE INDEX "hackathons_rels_users_id_idx" ON "hackathons_rels" USING btree ("users_id");
  CREATE INDEX "hackathon_entries_answers_order_idx" ON "hackathon_entries_answers" USING btree ("_order");
  CREATE INDEX "hackathon_entries_answers_parent_id_idx" ON "hackathon_entries_answers" USING btree ("_parent_id");
  CREATE INDEX "hackathon_entries_scores_order_idx" ON "hackathon_entries_scores" USING btree ("_order");
  CREATE INDEX "hackathon_entries_scores_parent_id_idx" ON "hackathon_entries_scores" USING btree ("_parent_id");
  CREATE INDEX "hackathon_entries_hackathon_idx" ON "hackathon_entries" USING btree ("hackathon_id");
  CREATE INDEX "hackathon_entries_learner_idx" ON "hackathon_entries" USING btree ("learner_id");
  CREATE INDEX "hackathon_entries_course_idx" ON "hackathon_entries" USING btree ("course_id");
  CREATE INDEX "hackathon_entries_status_idx" ON "hackathon_entries" USING btree ("status");
  CREATE INDEX "hackathon_entries_submitted_at_idx" ON "hackathon_entries" USING btree ("submitted_at");
  CREATE INDEX "hackathon_entries_reviewer_idx" ON "hackathon_entries" USING btree ("reviewer_id");
  CREATE INDEX "hackathon_entries_updated_at_idx" ON "hackathon_entries" USING btree ("updated_at");
  CREATE INDEX "hackathon_entries_created_at_idx" ON "hackathon_entries" USING btree ("created_at");
  CREATE UNIQUE INDEX "hackathon_learner_idx" ON "hackathon_entries" USING btree ("hackathon_id","learner_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_hackathons_fk" FOREIGN KEY ("hackathons_id") REFERENCES "public"."hackathons"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_hackathon_entries_fk" FOREIGN KEY ("hackathon_entries_id") REFERENCES "public"."hackathon_entries"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_hackathons_id_idx" ON "payload_locked_documents_rels" USING btree ("hackathons_id");
  CREATE INDEX "payload_locked_documents_rels_hackathon_entries_id_idx" ON "payload_locked_documents_rels" USING btree ("hackathon_entries_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "hackathons_criteria" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "hackathons_questions" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "hackathons" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "hackathons_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "hackathon_entries_answers" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "hackathon_entries_scores" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "hackathon_entries" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "hackathons_criteria" CASCADE;
  DROP TABLE "hackathons_questions" CASCADE;
  DROP TABLE "hackathons" CASCADE;
  DROP TABLE "hackathons_rels" CASCADE;
  DROP TABLE "hackathon_entries_answers" CASCADE;
  DROP TABLE "hackathon_entries_scores" CASCADE;
  DROP TABLE "hackathon_entries" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_hackathons_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_hackathon_entries_fk";
  
  DROP INDEX "payload_locked_documents_rels_hackathons_id_idx";
  DROP INDEX "payload_locked_documents_rels_hackathon_entries_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "hackathons_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "hackathon_entries_id";
  DROP TYPE "public"."enum_hackathons_difficulty";
  DROP TYPE "public"."enum_hackathons_eligibility";
  DROP TYPE "public"."enum_hackathons_answer_format";
  DROP TYPE "public"."enum_hackathons_status";
  DROP TYPE "public"."enum_hackathon_entries_status";`)
}
