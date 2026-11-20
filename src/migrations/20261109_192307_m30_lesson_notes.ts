import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_materials_format" AS ENUM('slides', 'notebook', 'dataset', 'reading', 'video', 'other');
  CREATE TABLE "lessons_notes" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"image_id" integer NOT NULL,
  	"text" varchar
  );
  
  CREATE TABLE "lessons_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"class_units_id" integer
  );
  
  ALTER TABLE "materials" ADD COLUMN "lesson_id" integer;
  ALTER TABLE "materials" ADD COLUMN "format" "enum_materials_format";
  ALTER TABLE "materials" ADD COLUMN "summary" varchar;
  ALTER TABLE "lessons_notes" ADD CONSTRAINT "lessons_notes_image_id_documents_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "lessons_notes" ADD CONSTRAINT "lessons_notes_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."lessons"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "lessons_rels" ADD CONSTRAINT "lessons_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."lessons"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "lessons_rels" ADD CONSTRAINT "lessons_rels_class_units_fk" FOREIGN KEY ("class_units_id") REFERENCES "public"."class_units"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "lessons_notes_order_idx" ON "lessons_notes" USING btree ("_order");
  CREATE INDEX "lessons_notes_parent_id_idx" ON "lessons_notes" USING btree ("_parent_id");
  CREATE INDEX "lessons_notes_image_idx" ON "lessons_notes" USING btree ("image_id");
  CREATE INDEX "lessons_rels_order_idx" ON "lessons_rels" USING btree ("order");
  CREATE INDEX "lessons_rels_parent_idx" ON "lessons_rels" USING btree ("parent_id");
  CREATE INDEX "lessons_rels_path_idx" ON "lessons_rels" USING btree ("path");
  CREATE INDEX "lessons_rels_class_units_id_idx" ON "lessons_rels" USING btree ("class_units_id");
  ALTER TABLE "materials" ADD CONSTRAINT "materials_lesson_id_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lessons"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "materials_lesson_idx" ON "materials" USING btree ("lesson_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "lessons_notes" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "lessons_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "lessons_notes" CASCADE;
  DROP TABLE "lessons_rels" CASCADE;
  ALTER TABLE "materials" DROP CONSTRAINT "materials_lesson_id_lessons_id_fk";
  
  DROP INDEX "materials_lesson_idx";
  ALTER TABLE "materials" DROP COLUMN "lesson_id";
  ALTER TABLE "materials" DROP COLUMN "format";
  ALTER TABLE "materials" DROP COLUMN "summary";
  DROP TYPE "public"."enum_materials_format";`)
}
