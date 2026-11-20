import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  GlobalAfterChangeHook,
} from 'payload'
// '.js' so Node's ESM resolver (seed scripts, Playwright helpers) finds it too.
import { revalidateTag, unstable_cache } from 'next/cache.js'

/** Cache tags for public data. Edits in the admin panel invalidate the matching tag. */
export type CacheTag = 'catalog' | 'content' | 'settings'

/**
 * Cache a read-only public query across requests until one of its tags is
 * invalidated (with an hourly safety refresh). Only for data that is the same
 * for every visitor — never for seat counts or anything user-specific.
 *
 * Production only: in development, seed scripts and tests write to the
 * database from outside the server and can't invalidate its cache, so
 * queries always read fresh data there.
 */
export function cachedQuery<Args extends unknown[], Result>(
  key: string,
  tags: CacheTag[],
  query: (...args: Args) => Promise<Result>,
): (...args: Args) => Promise<Result> {
  if (process.env.NODE_ENV !== 'production') return query
  return unstable_cache(query, [key], { tags, revalidate: 3600 })
}

/**
 * Mark tagged data stale so the next request reads fresh data. Only the
 * Next.js server has a cache to invalidate; seed scripts and tests run
 * without one, so there is nothing to do there.
 */
export function invalidate(tags: CacheTag[]): void {
  if (!process.env.NEXT_RUNTIME || process.env.NODE_ENV !== 'production') return
  for (const tag of tags) revalidateTag(tag, { expire: 0 })
}

/** Payload hooks that invalidate `tags` whenever a document changes or is deleted. */
export function invalidateOnChange(...tags: CacheTag[]) {
  const afterChange: CollectionAfterChangeHook = ({ doc }) => {
    invalidate(tags)
    return doc
  }
  const afterDelete: CollectionAfterDeleteHook = ({ doc }) => {
    invalidate(tags)
    return doc
  }
  return { afterChange: [afterChange], afterDelete: [afterDelete] }
}

/** Payload global hook that invalidates `tags` when the global is saved. */
export function invalidateGlobalOnChange(...tags: CacheTag[]): GlobalAfterChangeHook {
  return ({ doc }) => {
    invalidate(tags)
    return doc
  }
}
