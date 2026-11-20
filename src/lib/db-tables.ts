import type { PostgresAdapterArgs } from '@payloadcms/db-postgres'
import { integer, pgTable } from '@payloadcms/db-postgres/drizzle/pg-core'

/*
 * Tables Payload doesn't manage as collections: no admin screen, no REST or
 * GraphQL endpoint. They join Payload's Drizzle schema (afterSchemaInit), so
 * schema push (development) and `pnpm migrate:create` (tests, production)
 * create them like any other table — a table outside the schema would make
 * push try to drop it.
 */

/** The last student number given out in each sign-up year (India time). Written only by student-id-service.ts (D75). */
export const studentIdCounters = pgTable('student_id_counters', {
  year: integer('year').primaryKey(),
  last: integer('last').notNull(),
})

type SchemaHook = NonNullable<PostgresAdapterArgs['afterSchemaInit']>[number]

/** Adds the tables above to Payload's schema (postgresAdapter `afterSchemaInit`). */
export const addServiceTables: SchemaHook = ({ schema }) => ({
  ...schema,
  tables: { ...schema.tables, student_id_counters: studentIdCounters },
})
