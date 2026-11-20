import { type PostgresAdapter, sql } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

import type { Course } from '@/payload-types'

type SearchableCourse = Pick<
  Course,
  'title' | 'overview' | 'searchKeywords' | 'outcomes' | 'modules' | 'projects' | 'prerequisites'
>

/**
 * The text a course is found by: its title, subject, category, overview,
 * staff-entered keywords (e.g. "JS", "ML"), outcomes, syllabus and projects.
 * Stored on the course so Postgres full-text search can rank it.
 */
export function buildSearchText(
  course: SearchableCourse,
  names: { subject?: string | null; category?: string | null } = {},
): string {
  const parts: (string | null | undefined)[] = [
    course.title,
    names.subject,
    names.category,
    course.searchKeywords,
    course.overview,
    ...(course.outcomes ?? []).map((o) => o.item),
    ...(course.prerequisites ?? []).map((p) => p.item),
    ...(course.modules ?? []).flatMap((m) => [m.title, ...(m.topics ?? []).map((t) => t.item)]),
    ...(course.projects ?? []).flatMap((p) => [p.title, p.description]),
  ]
  return parts
    .filter((p): p is string => !!p && p.trim().length > 0)
    .map((p) => p.trim())
    .join('\n')
}

/** Escape LIKE wildcards so user input is matched literally. */
export function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, (c) => `\\${c}`)
}

export const MAX_QUERY_LENGTH = 100

/** Trim, collapse whitespace and cap the length of a search query. */
export function normalizeQuery(q: string | null | undefined): string {
  return (q ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY_LENGTH)
}

/**
 * Course ids matching a search, best match first. Uses English full-text
 * search (so "learning" also finds "learn"), plus a plain substring match so
 * partial words like "pyth" still work. Access control is NOT applied here —
 * callers must load the courses through Payload with access control on.
 */
export async function searchCourseIds(payload: Payload, query: string): Promise<number[]> {
  const q = normalizeQuery(query)
  if (!q) return []
  const db = (payload.db as unknown as PostgresAdapter).drizzle
  const like = `%${escapeLike(q)}%`
  const result = await db.execute<{ id: number }>(sql`
    select c.id
    from courses c, websearch_to_tsquery('english', ${q}) query
    where to_tsvector('english', coalesce(c.search_text, '')) @@ query
       or c.search_text ilike ${like}
       or c.title ilike ${like}
    order by
      (c.title ilike ${like}) desc,
      ts_rank(to_tsvector('english', coalesce(c.search_text, '')), query) desc,
      c.title asc
  `)
  return result.rows.map((row) => Number(row.id))
}
