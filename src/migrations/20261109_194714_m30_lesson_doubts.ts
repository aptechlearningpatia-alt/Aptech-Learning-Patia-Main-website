import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_lesson_doubts_status" AS ENUM('open', 'answered');
  CREATE TABLE "lesson_doubts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"lesson_id" integer NOT NULL,
  	"course_id" integer NOT NULL,
  	"batch_id" integer NOT NULL,
  	"learner_id" integer NOT NULL,
  	"asked_by" varchar NOT NULL,
  	"question" varchar NOT NULL,
  	"at_seconds" numeric,
  	"status" "enum_lesson_doubts_status" DEFAULT 'open' NOT NULL,
  	"public" boolean DEFAULT false,
  	"answer" varchar,
  	"answered_by_id" integer,
  	"answered_by_name" varchar,
  	"answered_by_profile_id" integer,
  	"answered_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "lesson_doubts_id" integer;
  ALTER TABLE "lesson_doubts" ADD CONSTRAINT "lesson_doubts_lesson_id_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lessons"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "lesson_doubts" ADD CONSTRAINT "lesson_doubts_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "lesson_doubts" ADD CONSTRAINT "lesson_doubts_batch_id_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."batches"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "lesson_doubts" ADD CONSTRAINT "lesson_doubts_learner_id_users_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "lesson_doubts" ADD CONSTRAINT "lesson_doubts_answered_by_id_users_id_fk" FOREIGN KEY ("answered_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "lesson_doubts" ADD CONSTRAINT "lesson_doubts_answered_by_profile_id_instructors_id_fk" FOREIGN KEY ("answered_by_profile_id") REFERENCES "public"."instructors"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "lesson_doubts_lesson_idx" ON "lesson_doubts" USING btree ("lesson_id");
  CREATE INDEX "lesson_doubts_course_idx" ON "lesson_doubts" USING btree ("course_id");
  CREATE INDEX "lesson_doubts_batch_idx" ON "lesson_doubts" USING btree ("batch_id");
  CREATE INDEX "lesson_doubts_learner_idx" ON "lesson_doubts" USING btree ("learner_id");
  CREATE INDEX "lesson_doubts_status_idx" ON "lesson_doubts" USING btree ("status");
  CREATE INDEX "lesson_doubts_answered_by_idx" ON "lesson_doubts" USING btree ("answered_by_id");
  CREATE INDEX "lesson_doubts_answered_by_profile_idx" ON "lesson_doubts" USING btree ("answered_by_profile_id");
  CREATE INDEX "lesson_doubts_updated_at_idx" ON "lesson_doubts" USING btree ("updated_at");
  CREATE INDEX "lesson_doubts_created_at_idx" ON "lesson_doubts" USING btree ("created_at");
  CREATE INDEX "lesson_status_idx" ON "lesson_doubts" USING btree ("lesson_id","status");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_lesson_doubts_fk" FOREIGN KEY ("lesson_doubts_id") REFERENCES "public"."lesson_doubts"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_lesson_doubts_id_idx" ON "payload_locked_documents_rels" USING btree ("lesson_doubts_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "lesson_doubts" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "lesson_doubts" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_lesson_doubts_fk";
  
  DROP INDEX "payload_locked_documents_rels_lesson_doubts_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "lesson_doubts_id";
  DROP TYPE "public"."enum_lesson_doubts_status";`)
}
