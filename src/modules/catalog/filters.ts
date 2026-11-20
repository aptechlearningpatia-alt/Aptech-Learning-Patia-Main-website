import { z } from 'zod'

import type { BatchView } from './views'
import { normalizeQuery } from './search'

/**
 * Catalog search and filters live in the URL so any view can be shared.
 * Unknown or invalid values are dropped rather than causing errors.
 */

export const DURATION_BUCKETS = {
  short: { min: 0, max: 6 },
  medium: { min: 7, max: 17 },
  long: { min: 18, max: Infinity },
} as const

/** Fee buckets in paise. */
export const FEE_BUCKETS = {
  under10k: { min: 0, max: 999_999 },
  '10k-30k': { min: 1_000_000, max: 3_000_000 },
  over30k: { min: 3_000_001, max: Infinity },
} as const

export const SCHEDULE_OPTIONS = ['weekday', 'weekend', 'morning', 'evening'] as const
export const AVAILABILITY_OPTIONS = ['open', 'soon'] as const
export const LEVEL_OPTIONS = [
  'beginner',
  'beginner_to_intermediate',
  'intermediate',
  'advanced',
] as const
export const LANGUAGE_OPTIONS = ['english', 'hindi'] as const

const optionalEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .string()
    .optional()
    .transform((v) =>
      (values as readonly string[]).includes(v ?? '') ? (v as T[number]) : undefined,
    )

const slugLike = z
  .string()
  .optional()
  .transform((v) => (v && /^[a-z0-9-]{1,80}$/.test(v) ? v : undefined))

export const filtersSchema = z.object({
  q: z
    .string()
    .optional()
    .transform((v) => normalizeQuery(v) || undefined),
  category: optionalEnum(['intensive', 'short_term', 'long_term']),
  subject: slugLike,
  level: optionalEnum(LEVEL_OPTIONS),
  duration: optionalEnum(['short', 'medium', 'long']),
  fee: optionalEnum(['under10k', '10k-30k', 'over30k']),
  language: optionalEnum(LANGUAGE_OPTIONS),
  schedule: optionalEnum(SCHEDULE_OPTIONS),
  availability: optionalEnum(AVAILABILITY_OPTIONS),
})

export type CatalogFilters = {
  q?: string
  category?: 'intensive' | 'short_term' | 'long_term'
  subject?: string
  level?: (typeof LEVEL_OPTIONS)[number]
  duration?: keyof typeof DURATION_BUCKETS
  fee?: keyof typeof FEE_BUCKETS
  language?: (typeof LANGUAGE_OPTIONS)[number]
  schedule?: (typeof SCHEDULE_OPTIONS)[number]
  availability?: (typeof AVAILABILITY_OPTIONS)[number]
}
export const FILTER_KEYS = Object.keys(filtersSchema.shape) as (keyof CatalogFilters)[]

/** Parse Next.js searchParams (values may be arrays) into clean filters. */
export function parseFilters(
  params: Record<string, string | string[] | undefined>,
): CatalogFilters {
  const first = Object.fromEntries(
    FILTER_KEYS.map((key) => {
      const value = params[key]
      return [key, Array.isArray(value) ? value[0] : value]
    }),
  )
  return filtersSchema.parse(first) as CatalogFilters
}

/** Build a /courses URL for a set of filters (keys in a stable order, blanks dropped). */
export function filtersToHref(filters: CatalogFilters, extra: Record<string, string> = {}): string {
  const params = new URLSearchParams()
  for (const key of FILTER_KEYS) {
    const value = filters[key]
    if (value) params.set(key, value)
  }
  for (const [key, value] of Object.entries(extra)) if (value) params.set(key, value)
  const query = params.toString()
  return query ? `/courses?${query}` : '/courses'
}

export function activeFilterCount(filters: CatalogFilters): number {
  return FILTER_KEYS.filter((key) => key !== 'q' && filters[key]).length
}

/** Duration filter on the course's length in weeks. */
export function matchesDuration(weeks: number, bucket: CatalogFilters['duration']): boolean {
  if (!bucket) return true
  const { min, max } = DURATION_BUCKETS[bucket]
  return weeks >= min && weeks <= max
}

const bookable = (b: BatchView) => b.status === 'open' || b.status === 'upcoming'

/**
 * Filters that depend on a course's batches. A course matches when at least
 * one bookable (open or upcoming) batch satisfies every batch filter at once,
 * e.g. "weekend" + "under ₹10,000" needs a weekend batch that is under ₹10,000.
 */
export function matchesBatchFilters(
  batches: BatchView[],
  filters: Pick<CatalogFilters, 'fee' | 'schedule' | 'availability'>,
  now: Date,
): boolean {
  const { fee, schedule, availability } = filters
  if (!fee && !schedule && !availability) return true

  const soonLimit = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
  return batches.filter(bookable).some((batch) => {
    if (fee) {
      const { min, max } = FEE_BUCKETS[fee]
      if (batch.feePaise < min || batch.feePaise > max) return false
    }
    if (schedule && !batch.tags.includes(schedule)) return false
    if (availability === 'open' && batch.status !== 'open') return false
    if (availability === 'soon') {
      const start = new Date(batch.firstClassAt)
      if (start < now || start > soonLimit) return false
    }
    return true
  })
}

export const MAX_COMPARE = 3

/** "a,b,a,NOT OK,c,d" → ["a","b","c"]: valid slugs, no duplicates, at most three. */
export function parseCompare(value: string | string[] | undefined): string[] {
  const raw = Array.isArray(value) ? value.join(',') : (value ?? '')
  const slugs = raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^[a-z0-9-]{1,80}$/.test(s))
  return [...new Set(slugs)].slice(0, MAX_COMPARE)
}

/** The compare list after adding or removing one course. */
export function toggleCompare(list: string[], slug: string): string[] {
  return list.includes(slug)
    ? list.filter((s) => s !== slug)
    : [...list, slug].slice(0, MAX_COMPARE)
}
