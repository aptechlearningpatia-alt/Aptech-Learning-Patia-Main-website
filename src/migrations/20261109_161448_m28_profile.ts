import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_users_career_goal_aim" AS ENUM('switch_careers', 'grow_in_role', 'first_role');
  CREATE TABLE "users_texts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"text" varchar
  );
  
  ALTER TABLE "users" ADD COLUMN "preferred_name" varchar;
  ALTER TABLE "users" ADD COLUMN "languages" varchar;
  ALTER TABLE "users" ADD COLUMN "linkedin_url" varchar;
  ALTER TABLE "users" ADD COLUMN "best_time" varchar;
  ALTER TABLE "users" ADD COLUMN "notifications_mentor_feedback" boolean DEFAULT true;
  ALTER TABLE "users" ADD COLUMN "background_qualification" varchar;
  ALTER TABLE "users" ADD COLUMN "background_passing_year" numeric;
  ALTER TABLE "users" ADD COLUMN "background_current_work" varchar;
  ALTER TABLE "users" ADD COLUMN "career_goal_aim" "enum_users_career_goal_aim";
  ALTER TABLE "users" ADD COLUMN "password_set_at" timestamp(3) with time zone;
  ALTER TABLE "users_texts" ADD CONSTRAINT "users_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "users_texts_order_parent" ON "users_texts" USING btree ("order","parent_id");`)
  // M28: carry the old background answers over to the new profile fields (the old columns stay
  // until M33). A no-op on an empty database.
  await db.execute(sql`
  UPDATE "users" SET
    "background_qualification" = COALESCE("background_qualification", NULLIF(btrim("background_degree_year"), '')),
    "background_passing_year" = COALESCE("background_passing_year",
      substring("background_degree_year" from '(?:19|20)[0-9]{2}')::numeric),
    "background_current_work" = COALESCE("background_current_work", NULLIF(btrim("background_college"), ''),
      CASE "background_employment"
        WHEN 'student' THEN 'Studying' WHEN 'employed' THEN 'Working' WHEN 'between_jobs' THEN 'Between jobs'
        WHEN 'self_employed' THEN 'Self-employed' END)
  WHERE "background_degree_year" IS NOT NULL OR "background_college" IS NOT NULL OR "background_employment" IS NOT NULL;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "users_texts" CASCADE;
  ALTER TABLE "users" DROP COLUMN "preferred_name";
  ALTER TABLE "users" DROP COLUMN "languages";
  ALTER TABLE "users" DROP COLUMN "linkedin_url";
  ALTER TABLE "users" DROP COLUMN "best_time";
  ALTER TABLE "users" DROP COLUMN "notifications_mentor_feedback";
  ALTER TABLE "users" DROP COLUMN "background_qualification";
  ALTER TABLE "users" DROP COLUMN "background_passing_year";
  ALTER TABLE "users" DROP COLUMN "background_current_work";
  ALTER TABLE "users" DROP COLUMN "career_goal_aim";
  ALTER TABLE "users" DROP COLUMN "password_set_at";
  DROP TYPE "public"."enum_users_career_goal_aim";`)
}
