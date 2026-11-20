import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "site_settings" ADD COLUMN "intro_offer_active" boolean DEFAULT false;
  ALTER TABLE "site_settings" ADD COLUMN "intro_offer_mock_interview_rupees" numeric DEFAULT 199;
  ALTER TABLE "site_settings" ADD COLUMN "intro_offer_resume_building_rupees" numeric DEFAULT 299;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "site_settings" DROP COLUMN "intro_offer_active";
  ALTER TABLE "site_settings" DROP COLUMN "intro_offer_mock_interview_rupees";
  ALTER TABLE "site_settings" DROP COLUMN "intro_offer_resume_building_rupees";`)
}
