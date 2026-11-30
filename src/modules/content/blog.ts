import type { ArticleTopic } from './topics'

/** Cards the blog shows after the featured article before "Show N more articles". */
export const BLOG_PAGE_SIZE = 6

/** The topic a `?topic=` value names; null for a missing or unknown value (= all articles). */
export function parseTopicParam(
  value: unknown,
  topics: readonly ArticleTopic[],
): ArticleTopic | null {
  if (typeof value !== 'string') return null
  return topics.find((topic) => topic.slug === value) ?? null
}

/** The `?show=` value that lists every article at once (the no-JS "Show N more articles"). */
export const SHOW_ALL_PARAM = 'all'

/** What the blog needs to know about an article to place it. */
export type BlogPlaceable = { topic: ArticleTopic | null; featured: boolean }

const sameTopic = (a: ArticleTopic | null, b: ArticleTopic | null) =>
  !!a && !!b && a.slug === b.slug

/** The blog for one filter: what is shown first, in the grid, behind "more", and the filter's counts. */
export type BlogView<T extends BlogPlaceable> = {
  topic: ArticleTopic | null
  /** The big card: only in the "All" view. */
  featured: T | null
  /** Cards in the grid. */
  shown: T[]
  /** Cards behind "Show N more articles" (All view only). */
  more: T[]
  /** Articles that match the filter. */
  total: number
  /** Every published article. */
  all: number
  /** Filter options with their counts, in the topics' order; topics without articles are left out (except the chosen one). */
  topics: { topic: ArticleTopic; count: number }[]
}

/**
 * Arrange the blog (`articles` newest first). "All": the newest article
 * flagged as featured (else the newest) on its own, the next `pageSize` in
 * the grid and the rest behind "more". A topic: every article on it in the
 * grid, no featured card.
 */
export function blogView<T extends BlogPlaceable>(
  articles: T[],
  topic: ArticleTopic | null,
  allTopics: readonly ArticleTopic[],
  pageSize: number = BLOG_PAGE_SIZE,
): BlogView<T> {
  const topics = allTopics
    .map((t) => ({ topic: t, count: articles.filter((a) => sameTopic(a.topic, t)).length }))
    .filter((t) => t.count > 0 || sameTopic(t.topic, topic))
  if (topic) {
    const pool = articles.filter((a) => sameTopic(a.topic, topic))
    return {
      topic,
      featured: null,
      shown: pool,
      more: [],
      total: pool.length,
      all: articles.length,
      topics,
    }
  }
  const featured = articles.find((a) => a.featured) ?? articles[0] ?? null
  const rest = articles.filter((a) => a !== featured)
  return {
    topic: null,
    featured,
    shown: rest.slice(0, pageSize),
    more: rest.slice(pageSize),
    total: articles.length,
    all: articles.length,
    topics,
  }
}

/** The blog address for a filter, e.g. `/resources?topic=ai#blog`. */
export function blogHref(
  path: string,
  topic: Pick<ArticleTopic, 'slug'> | null,
  { showAll = false, anchor }: { showAll?: boolean; anchor?: string } = {},
): string {
  const params = new URLSearchParams()
  if (topic) params.set('topic', topic.slug)
  if (showAll) params.set('show', SHOW_ALL_PARAM)
  const query = params.toString()
  return `${path}${query ? `?${query}` : ''}${anchor ? `#${anchor}` : ''}`
}
