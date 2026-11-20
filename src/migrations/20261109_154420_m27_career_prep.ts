import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_career_prep_items_item" AS ENUM('resume', 'linkedin', 'portfolio', 'mock_interviews');
  CREATE TYPE "public"."enum_career_prep_items_status" AS ENUM('not_started', 'in_progress', 'in_review', 'done');
  ALTER TYPE "public"."enum_support_requests_category" ADD VALUE 'career' BEFORE 'technical';
  CREATE TABLE "career_prep_items" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"learner_id" integer NOT NULL,
  	"item" "enum_career_prep_items_item" NOT NULL,
  	"status" "enum_career_prep_items_status" DEFAULT 'not_started' NOT NULL,
  	"count" numeric,
  	"goal" numeric,
  	"note" varchar,
  	"changed_by_id" integer,
  	"changed_by_name" varchar,
  	"changed_at" timestamp(3) with time zone NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "career_prep_items_id" integer;
  ALTER TABLE "career_prep_items" ADD CONSTRAINT "career_prep_items_learner_id_users_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "career_prep_items" ADD CONSTRAINT "career_prep_items_changed_by_id_users_id_fk" FOREIGN KEY ("changed_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "career_prep_items_learner_idx" ON "career_prep_items" USING btree ("learner_id");
  CREATE INDEX "career_prep_items_status_idx" ON "career_prep_items" USING btree ("status");
  CREATE INDEX "career_prep_items_changed_by_idx" ON "career_prep_items" USING btree ("changed_by_id");
  CREATE INDEX "career_prep_items_updated_at_idx" ON "career_prep_items" USING btree ("updated_at");
  CREATE INDEX "career_prep_items_created_at_idx" ON "career_prep_items" USING btree ("created_at");
  CREATE UNIQUE INDEX "learner_item_idx" ON "career_prep_items" USING btree ("learner_id","item");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_career_prep_items_fk" FOREIGN KEY ("career_prep_items_id") REFERENCES "public"."career_prep_items"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_career_prep_items_id_idx" ON "payload_locked_documents_rels" USING btree ("career_prep_items_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "career_prep_items" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "career_prep_items" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_career_prep_items_fk";
  
  ALTER TABLE "support_requests" ALTER COLUMN "category" SET DATA TYPE text;
  DROP TYPE "public"."enum_support_requests_category";
  CREATE TYPE "public"."enum_support_requests_category" AS ENUM('enrollment', 'payment', 'classes', 'technical', 'other');
  ALTER TABLE "support_requests" ALTER COLUMN "category" SET DATA TYPE "public"."enum_support_requests_category" USING "category"::"public"."enum_support_requests_category";
  DROP INDEX "payload_locked_documents_rels_career_prep_items_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "career_prep_items_id";
  DROP TYPE "public"."enum_career_prep_items_item";
  DROP TYPE "public"."enum_career_prep_items_status";`)
}
