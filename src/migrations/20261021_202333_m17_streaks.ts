import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "study_days" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"learner_id" integer NOT NULL,
  	"date" varchar NOT NULL,
  	"timezone" varchar NOT NULL,
  	"first_activity_at" timestamp(3) with time zone NOT NULL,
  	"submission_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "study_days_id" integer;
  ALTER TABLE "study_days" ADD CONSTRAINT "study_days_learner_id_users_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "study_days" ADD CONSTRAINT "study_days_submission_id_practice_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."practice_submissions"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "study_days_learner_idx" ON "study_days" USING btree ("learner_id");
  CREATE INDEX "study_days_submission_idx" ON "study_days" USING btree ("submission_id");
  CREATE INDEX "study_days_updated_at_idx" ON "study_days" USING btree ("updated_at");
  CREATE INDEX "study_days_created_at_idx" ON "study_days" USING btree ("created_at");
  CREATE UNIQUE INDEX "learner_date_idx" ON "study_days" USING btree ("learner_id","date");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_study_days_fk" FOREIGN KEY ("study_days_id") REFERENCES "public"."study_days"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_study_days_id_idx" ON "payload_locked_documents_rels" USING btree ("study_days_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "study_days" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "study_days" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_study_days_fk";
  
  DROP INDEX "payload_locked_documents_rels_study_days_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "study_days_id";`)
}
