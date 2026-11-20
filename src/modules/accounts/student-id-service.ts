import { sql } from '@payloadcms/db-postgres'
import type { PayloadRequest } from 'payload'

import { txDb } from '@/lib/db'

import { formatStudentId, STUDENT_ID_TIMEZONE, studentIdPrefix, studentIdYear } from './student-id'

/** Raw SQL inside a transaction: `await txDb(req)`, or a migration's `db`. */
type SqlDb = Awaited<ReturnType<typeof txDb>>

/**
 * Takes the next number of `year` (the year's first sign-up creates its
 * counter at 1). One atomic upsert: the counter row stays locked until the
 * caller's transaction ends, so parallel sign-ups queue for it and never share
 * a number, and a sign-up that fails gives its number back. Never max()+1.
 */
export async function nextStudentNumber(req: PayloadRequest, year: number): Promise<number> {
  if (!req.transactionID)
    throw new Error('Student numbers are taken inside the transaction that saves the account.')
  const db = await txDb(req)
  const { rows } = await db.execute<{ last: number }>(sql`
    insert into student_id_counters (year, last) values (${year}, 1)
    on conflict (year) do update set last = student_id_counters.last + 1
    returning last
  `)
  return rows[0]!.last
}

/**
 * A new student ID for an account saved now (`now` for tests), inside `req`'s
 * transaction. Throws StudentIdsExhaustedError after 99,999 in a year — the
 * transaction then rolls back, counter included.
 */
export async function assignStudentId(req: PayloadRequest, now = new Date()): Promise<string> {
  const year = studentIdYear(now)
  return formatStudentId(year, await nextStudentNumber(req, year))
}

/**
 * Gives every student without an ID one, in sign-up order within each sign-up
 * year (India time), continuing that year's numbering. Students who already
 * have an ID are never touched, so running it again does nothing. Used by the
 * M24 migration and `pnpm seed` (local databases are built by schema push).
 * Must run inside a transaction: past 99,999 in a year it throws before
 * writing that year's IDs, and the caller's transaction rolls back.
 * Returns how many IDs it gave out.
 */
export async function backfillStudentIds(db: SqlDb): Promise<number> {
  const { rows } = await db.execute<{ id: number; year: number }>(sql`
    select id, extract(year from created_at at time zone ${STUDENT_ID_TIMEZONE}::text)::int as year
      from users
     where role = 'student' and student_id is null
     order by created_at, id
  `)
  const byYear = new Map<number, number[]>()
  for (const { id, year } of rows) byYear.set(year, [...(byYear.get(year) ?? []), id])

  for (const [year, ids] of byYear) {
    // Continue after the counter — or after the highest ID already given that year, if higher.
    const { rows: highest } = await db.execute<{ n: number | null }>(sql`
      select max(substr(student_id, 6)::int) as n from users
       where student_id like ${`${studentIdPrefix(year)}%`}
    `)
    const used = highest[0]?.n ?? 0
    const { rows: counter } = await db.execute<{ last: number }>(sql`
      insert into student_id_counters (year, last) values (${year}, ${used + ids.length})
      on conflict (year) do update
        set last = greatest(student_id_counters.last, ${used}) + ${ids.length}
      returning last
    `)
    const first = counter[0]!.last - ids.length + 1
    // Formatting first: past 99,999 this throws before anything of this year is written.
    const studentIds = ids.map((_, i) => formatStudentId(year, first + i))
    for (const [i, id] of ids.entries()) {
      await db.execute(sql`
        update users set student_id = ${studentIds[i]} where id = ${id} and student_id is null
      `)
    }
  }
  return rows.length
}
