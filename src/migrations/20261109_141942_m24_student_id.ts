import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

import { backfillStudentIds } from '@/modules/accounts/student-id-service'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "student_id_counters" (
  	"year" integer PRIMARY KEY NOT NULL,
  	"last" integer NOT NULL
  );
  
  ALTER TABLE "users" ADD COLUMN "student_id" varchar;
  CREATE UNIQUE INDEX "users_student_id_idx" ON "users" USING btree ("student_id");`)
  // M24 (D75): every existing student gets an ID, in sign-up order within each sign-up year (India time).
  await backfillStudentIds(db)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "student_id_counters" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "student_id_counters" CASCADE;
  DROP INDEX "users_student_id_idx";
  ALTER TABLE "users" DROP COLUMN "student_id";`)
}
