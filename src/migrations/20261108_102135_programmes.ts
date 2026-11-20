import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_courses_phases_kind" AS ENUM('foundation', 'core', 'specialisation', 'capstone');
  CREATE TYPE "public"."enum_courses_tone" AS ENUM('teal', 'coral', 'indigo', 'violet', 'sky', 'saffron');
  CREATE TYPE "public"."enum_courses_art" AS ENUM('network', 'chart', 'code', 'cloud');
  CREATE TYPE "public"."enum__courses_v_version_phases_kind" AS ENUM('foundation', 'core', 'specialisation', 'capstone');
  CREATE TYPE "public"."enum__courses_v_version_tone" AS ENUM('teal', 'coral', 'indigo', 'violet', 'sky', 'saffron');
  CREATE TYPE "public"."enum__courses_v_version_art" AS ENUM('network', 'chart', 'code', 'cloud');
  CREATE TYPE "public"."enum_batches_level" AS ENUM('beginner', 'intermediate', 'advanced');
  CREATE TYPE "public"."enum_batches_batch_type" AS ENUM('weekday', 'weekend', 'fast_track');
  CREATE TYPE "public"."enum_stories_level" AS ENUM('beginner', 'intermediate', 'advanced');
  CREATE TYPE "public"."enum_stories_batch_type" AS ENUM('weekday', 'weekend', 'fast_track');
  CREATE TYPE "public"."enum__stories_v_version_level" AS ENUM('beginner', 'intermediate', 'advanced');
  CREATE TYPE "public"."enum__stories_v_version_batch_type" AS ENUM('weekday', 'weekend', 'fast_track');
  CREATE TYPE "public"."enum_articles_topic" AS ENUM('career_guide', 'interview_prep', 'data', 'ai', 'full_stack', 'cloud_devops');
  CREATE TYPE "public"."enum_articles_art" AS ENUM('path', 'bars', 'network', 'code', 'chat', 'cloud');
  CREATE TYPE "public"."enum__articles_v_version_topic" AS ENUM('career_guide', 'interview_prep', 'data', 'ai', 'full_stack', 'cloud_devops');
  CREATE TYPE "public"."enum__articles_v_version_art" AS ENUM('path', 'bars', 'network', 'code', 'chat', 'cloud');
  CREATE TABLE "courses_career_paths" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"item" varchar
  );
  
  CREATE TABLE "courses_phases_skills" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"item" varchar
  );
  
  CREATE TABLE "courses_phases_topics" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"detail" varchar
  );
  
  CREATE TABLE "courses_phases" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"kind" "enum_courses_phases_kind",
  	"title" varchar,
  	"outcome" varchar,
  	"weeks_beginner" numeric,
  	"weeks_intermediate" numeric,
  	"weeks_advanced" numeric,
  	"project" varchar,
  	"why_it_matters" varchar
  );
  
  CREATE TABLE "courses_labs_tags" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"item" varchar
  );
  
  CREATE TABLE "courses_labs" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"summary" varchar
  );
  
  CREATE TABLE "_courses_v_version_career_paths" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"item" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_courses_v_version_phases_skills" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"item" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_courses_v_version_phases_topics" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"detail" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_courses_v_version_phases" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"kind" "enum__courses_v_version_phases_kind",
  	"title" varchar,
  	"outcome" varchar,
  	"weeks_beginner" numeric,
  	"weeks_intermediate" numeric,
  	"weeks_advanced" numeric,
  	"project" varchar,
  	"why_it_matters" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_courses_v_version_labs_tags" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"item" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_courses_v_version_labs" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"summary" varchar,
  	"_uuid" varchar
  );
  
  ALTER TABLE "courses" ADD COLUMN "short_name" varchar;
  ALTER TABLE "courses" ADD COLUMN "tone" "enum_courses_tone";
  ALTER TABLE "courses" ADD COLUMN "art" "enum_courses_art";
  ALTER TABLE "courses" ADD COLUMN "full_name" varchar;
  ALTER TABLE "courses" ADD COLUMN "headline" varchar;
  ALTER TABLE "courses" ADD COLUMN "tagline" varchar;
  ALTER TABLE "courses" ADD COLUMN "order" numeric DEFAULT 0;
  ALTER TABLE "_courses_v" ADD COLUMN "version_short_name" varchar;
  ALTER TABLE "_courses_v" ADD COLUMN "version_tone" "enum__courses_v_version_tone";
  ALTER TABLE "_courses_v" ADD COLUMN "version_art" "enum__courses_v_version_art";
  ALTER TABLE "_courses_v" ADD COLUMN "version_full_name" varchar;
  ALTER TABLE "_courses_v" ADD COLUMN "version_headline" varchar;
  ALTER TABLE "_courses_v" ADD COLUMN "version_tagline" varchar;
  ALTER TABLE "_courses_v" ADD COLUMN "version_order" numeric DEFAULT 0;
  ALTER TABLE "batches" ADD COLUMN "level" "enum_batches_level";
  ALTER TABLE "batches" ADD COLUMN "batch_type" "enum_batches_batch_type";
  ALTER TABLE "instructors" ADD COLUMN "quote" varchar;
  ALTER TABLE "instructors_rels" ADD COLUMN "courses_id" integer;
  ALTER TABLE "stories" ADD COLUMN "quote" varchar;
  ALTER TABLE "stories" ADD COLUMN "level" "enum_stories_level";
  ALTER TABLE "stories" ADD COLUMN "batch_type" "enum_stories_batch_type";
  ALTER TABLE "_stories_v" ADD COLUMN "version_quote" varchar;
  ALTER TABLE "_stories_v" ADD COLUMN "version_level" "enum__stories_v_version_level";
  ALTER TABLE "_stories_v" ADD COLUMN "version_batch_type" "enum__stories_v_version_batch_type";
  ALTER TABLE "articles" ADD COLUMN "topic" "enum_articles_topic";
  ALTER TABLE "articles" ADD COLUMN "art" "enum_articles_art";
  ALTER TABLE "_articles_v" ADD COLUMN "version_topic" "enum__articles_v_version_topic";
  ALTER TABLE "_articles_v" ADD COLUMN "version_art" "enum__articles_v_version_art";
  ALTER TABLE "site_settings" ADD COLUMN "whatsapp_community_url" varchar;
  ALTER TABLE "courses_career_paths" ADD CONSTRAINT "courses_career_paths_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "courses_phases_skills" ADD CONSTRAINT "courses_phases_skills_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."courses_phases"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "courses_phases_topics" ADD CONSTRAINT "courses_phases_topics_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."courses_phases"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "courses_phases" ADD CONSTRAINT "courses_phases_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "courses_labs_tags" ADD CONSTRAINT "courses_labs_tags_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."courses_labs"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "courses_labs" ADD CONSTRAINT "courses_labs_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_courses_v_version_career_paths" ADD CONSTRAINT "_courses_v_version_career_paths_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_courses_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_courses_v_version_phases_skills" ADD CONSTRAINT "_courses_v_version_phases_skills_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_courses_v_version_phases"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_courses_v_version_phases_topics" ADD CONSTRAINT "_courses_v_version_phases_topics_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_courses_v_version_phases"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_courses_v_version_phases" ADD CONSTRAINT "_courses_v_version_phases_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_courses_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_courses_v_version_labs_tags" ADD CONSTRAINT "_courses_v_version_labs_tags_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_courses_v_version_labs"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_courses_v_version_labs" ADD CONSTRAINT "_courses_v_version_labs_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_courses_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "courses_career_paths_order_idx" ON "courses_career_paths" USING btree ("_order");
  CREATE INDEX "courses_career_paths_parent_id_idx" ON "courses_career_paths" USING btree ("_parent_id");
  CREATE INDEX "courses_phases_skills_order_idx" ON "courses_phases_skills" USING btree ("_order");
  CREATE INDEX "courses_phases_skills_parent_id_idx" ON "courses_phases_skills" USING btree ("_parent_id");
  CREATE INDEX "courses_phases_topics_order_idx" ON "courses_phases_topics" USING btree ("_order");
  CREATE INDEX "courses_phases_topics_parent_id_idx" ON "courses_phases_topics" USING btree ("_parent_id");
  CREATE INDEX "courses_phases_order_idx" ON "courses_phases" USING btree ("_order");
  CREATE INDEX "courses_phases_parent_id_idx" ON "courses_phases" USING btree ("_parent_id");
  CREATE INDEX "courses_labs_tags_order_idx" ON "courses_labs_tags" USING btree ("_order");
  CREATE INDEX "courses_labs_tags_parent_id_idx" ON "courses_labs_tags" USING btree ("_parent_id");
  CREATE INDEX "courses_labs_order_idx" ON "courses_labs" USING btree ("_order");
  CREATE INDEX "courses_labs_parent_id_idx" ON "courses_labs" USING btree ("_parent_id");
  CREATE INDEX "_courses_v_version_career_paths_order_idx" ON "_courses_v_version_career_paths" USING btree ("_order");
  CREATE INDEX "_courses_v_version_career_paths_parent_id_idx" ON "_courses_v_version_career_paths" USING btree ("_parent_id");
  CREATE INDEX "_courses_v_version_phases_skills_order_idx" ON "_courses_v_version_phases_skills" USING btree ("_order");
  CREATE INDEX "_courses_v_version_phases_skills_parent_id_idx" ON "_courses_v_version_phases_skills" USING btree ("_parent_id");
  CREATE INDEX "_courses_v_version_phases_topics_order_idx" ON "_courses_v_version_phases_topics" USING btree ("_order");
  CREATE INDEX "_courses_v_version_phases_topics_parent_id_idx" ON "_courses_v_version_phases_topics" USING btree ("_parent_id");
  CREATE INDEX "_courses_v_version_phases_order_idx" ON "_courses_v_version_phases" USING btree ("_order");
  CREATE INDEX "_courses_v_version_phases_parent_id_idx" ON "_courses_v_version_phases" USING btree ("_parent_id");
  CREATE INDEX "_courses_v_version_labs_tags_order_idx" ON "_courses_v_version_labs_tags" USING btree ("_order");
  CREATE INDEX "_courses_v_version_labs_tags_parent_id_idx" ON "_courses_v_version_labs_tags" USING btree ("_parent_id");
  CREATE INDEX "_courses_v_version_labs_order_idx" ON "_courses_v_version_labs" USING btree ("_order");
  CREATE INDEX "_courses_v_version_labs_parent_id_idx" ON "_courses_v_version_labs" USING btree ("_parent_id");
  ALTER TABLE "instructors_rels" ADD CONSTRAINT "instructors_rels_courses_fk" FOREIGN KEY ("courses_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "batches_level_idx" ON "batches" USING btree ("level");
  CREATE INDEX "batches_batch_type_idx" ON "batches" USING btree ("batch_type");
  CREATE INDEX "instructors_rels_courses_id_idx" ON "instructors_rels" USING btree ("courses_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "courses_career_paths" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "courses_phases_skills" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "courses_phases_topics" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "courses_phases" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "courses_labs_tags" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "courses_labs" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_courses_v_version_career_paths" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_courses_v_version_phases_skills" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_courses_v_version_phases_topics" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_courses_v_version_phases" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_courses_v_version_labs_tags" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_courses_v_version_labs" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "courses_career_paths" CASCADE;
  DROP TABLE "courses_phases_skills" CASCADE;
  DROP TABLE "courses_phases_topics" CASCADE;
  DROP TABLE "courses_phases" CASCADE;
  DROP TABLE "courses_labs_tags" CASCADE;
  DROP TABLE "courses_labs" CASCADE;
  DROP TABLE "_courses_v_version_career_paths" CASCADE;
  DROP TABLE "_courses_v_version_phases_skills" CASCADE;
  DROP TABLE "_courses_v_version_phases_topics" CASCADE;
  DROP TABLE "_courses_v_version_phases" CASCADE;
  DROP TABLE "_courses_v_version_labs_tags" CASCADE;
  DROP TABLE "_courses_v_version_labs" CASCADE;
  ALTER TABLE "instructors_rels" DROP CONSTRAINT "instructors_rels_courses_fk";
  
  DROP INDEX "batches_level_idx";
  DROP INDEX "batches_batch_type_idx";
  DROP INDEX "instructors_rels_courses_id_idx";
  ALTER TABLE "courses" DROP COLUMN "short_name";
  ALTER TABLE "courses" DROP COLUMN "tone";
  ALTER TABLE "courses" DROP COLUMN "art";
  ALTER TABLE "courses" DROP COLUMN "full_name";
  ALTER TABLE "courses" DROP COLUMN "headline";
  ALTER TABLE "courses" DROP COLUMN "tagline";
  ALTER TABLE "courses" DROP COLUMN "order";
  ALTER TABLE "_courses_v" DROP COLUMN "version_short_name";
  ALTER TABLE "_courses_v" DROP COLUMN "version_tone";
  ALTER TABLE "_courses_v" DROP COLUMN "version_art";
  ALTER TABLE "_courses_v" DROP COLUMN "version_full_name";
  ALTER TABLE "_courses_v" DROP COLUMN "version_headline";
  ALTER TABLE "_courses_v" DROP COLUMN "version_tagline";
  ALTER TABLE "_courses_v" DROP COLUMN "version_order";
  ALTER TABLE "batches" DROP COLUMN "level";
  ALTER TABLE "batches" DROP COLUMN "batch_type";
  ALTER TABLE "instructors" DROP COLUMN "quote";
  ALTER TABLE "instructors_rels" DROP COLUMN "courses_id";
  ALTER TABLE "stories" DROP COLUMN "quote";
  ALTER TABLE "stories" DROP COLUMN "level";
  ALTER TABLE "stories" DROP COLUMN "batch_type";
  ALTER TABLE "_stories_v" DROP COLUMN "version_quote";
  ALTER TABLE "_stories_v" DROP COLUMN "version_level";
  ALTER TABLE "_stories_v" DROP COLUMN "version_batch_type";
  ALTER TABLE "articles" DROP COLUMN "topic";
  ALTER TABLE "articles" DROP COLUMN "art";
  ALTER TABLE "_articles_v" DROP COLUMN "version_topic";
  ALTER TABLE "_articles_v" DROP COLUMN "version_art";
  ALTER TABLE "site_settings" DROP COLUMN "whatsapp_community_url";
  DROP TYPE "public"."enum_courses_phases_kind";
  DROP TYPE "public"."enum_courses_tone";
  DROP TYPE "public"."enum_courses_art";
  DROP TYPE "public"."enum__courses_v_version_phases_kind";
  DROP TYPE "public"."enum__courses_v_version_tone";
  DROP TYPE "public"."enum__courses_v_version_art";
  DROP TYPE "public"."enum_batches_level";
  DROP TYPE "public"."enum_batches_batch_type";
  DROP TYPE "public"."enum_stories_level";
  DROP TYPE "public"."enum_stories_batch_type";
  DROP TYPE "public"."enum__stories_v_version_level";
  DROP TYPE "public"."enum__stories_v_version_batch_type";
  DROP TYPE "public"."enum_articles_topic";
  DROP TYPE "public"."enum_articles_art";
  DROP TYPE "public"."enum__articles_v_version_topic";
  DROP TYPE "public"."enum__articles_v_version_art";`)
}
