import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "users" ADD COLUMN "id_card_token" varchar;
  CREATE UNIQUE INDEX "users_id_card_token_idx" ON "users" USING btree ("id_card_token");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "users_id_card_token_idx";
  ALTER TABLE "users" DROP COLUMN "id_card_token";`)
}
