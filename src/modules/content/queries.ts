import 'server-only'

import config from '@payload-config'
import { getPayload } from 'payload'
import { cache } from 'react'

import { cachedQuery } from '@/lib/cache'
import { type ImageRef, imageRef } from '@/lib/media'

import type {
  Article,
  Banner,
  Course,
  Instructor,
  Opportunity,
  Page,
  PageContent,
  Story,
} from '@/payload-types'

import { readingMinutes } from './reading'
import { type ArticleArt, ARTICLE_ARTS, type ArticleTopic, toArticleTopic } from './topics'

/**
 * Public content queries (stories, articles, pages, banners, instructors,
 * learning paths). Access control is on and there is no user, so only
 * published / visible documents are ever returned.
 */
const PUBLIC = { overrideAccess: false } as const
const payload = () => getPayload({ config })

export const listStories = cache(
  cachedQuery(
    'list-stories',
    ['content', 'catalog'],
    async (limit: number = 50): Promise<Story[]> => {
      const { docs } = await (
        await payload()
      ).find({ collection: 'stories', sort: '-publishedAt', depth: 1, limit, ...PUBLIC })
      return docs
    },
  ),
)

/** The latest published stories that carry a quote (for the home page). */
export const listStoryHighlights = cache(
  cachedQuery(
    'story-highlights',
    ['content', 'catalog'],
    async (limit: number = 2): Promise<Story[]> => {
      const { docs } = await (
        await payload()
      ).find({
        collection: 'stories',
        where: { quote: { exists: true } },
        // Newest first; the creation time breaks ties, so the order never shifts between requests.
        sort: ['-publishedAt', '-createdAt'],
        depth: 1,
        limit: limit * 3,
        ...PUBLIC,
      })
      return docs.filter((story) => story.quote?.trim()).slice(0, limit)
    },
  ),
)

/**
 * Up to `limit` published stories with a quote for a programme page (M22):
 * this programme's first, then other programmes' (each newest first).
 */
export const listProgrammeStories = cache(
  async (programmeId: number, limit: number = 2): Promise<Story[]> => {
    const stories = await listStoryHighlights(24)
    const courseOf = (story: Story) =>
      (typeof story.course === 'object' ? story.course?.id : story.course) ?? null
    return [
      ...stories.filter((story) => courseOf(story) === programmeId),
      ...stories.filter((story) => courseOf(story) !== programmeId),
    ].slice(0, limit)
  },
)

/** An article as a card: no body, just how long it takes to read. */
export type ArticleCard = {
  id: number
  slug: string
  title: string
  topic: ArticleTopic
  art: ArticleArt
  cover: ImageRef | null
  author: string | null
  minutes: number
}

/** The latest published articles that have a topic, as cards (the body is reduced to a read time). */
export const listLatestArticles = cache(
  cachedQuery(
    'latest-articles',
    ['content', 'catalog'],
    async (limit: number = 3): Promise<ArticleCard[]> => {
      const { docs } = await (
        await payload()
      ).find({
        collection: 'articles',
        where: { topic: { exists: true } },
        populate: { 'article-topics': { name: true, slug: true, art: true } },
        sort: '-publishedAt',
        depth: 1,
        limit,
        ...PUBLIC,
      })
      return docs.flatMap((article) => {
        const topic = toArticleTopic(article.topic)
        return article.slug && topic
          ? [
              {
                id: article.id,
                slug: article.slug,
                title: article.title,
                topic,
                art: article.art ?? topic.art ?? 'path',
                cover: imageRef(article.cover),
                author:
                  typeof article.author === 'object' && article.author ? article.author.name : null,
                minutes: readingMinutes(article.body),
              },
            ]
          : []
      })
    },
  ),
)

/** Every blog topic, in filter order (D143). */
export const listArticleTopics = cache(
  cachedQuery('article-topics', ['content'], async (): Promise<ArticleTopic[]> => {
    const { docs } = await (
      await payload()
    ).find({
      collection: 'article-topics',
      sort: ['order', 'name'],
      pagination: false,
      select: { name: true, slug: true, art: true },
      ...PUBLIC,
    })
    return docs.flatMap((doc) => {
      const topic = toArticleTopic(doc)
      return topic ? [topic] : []
    })
  }),
)

/** An article on the blog: a card's worth of data (the body reduced to a read time). */
export type BlogArticle = {
  id: number
  slug: string
  title: string
  excerpt: string
  topic: ArticleTopic | null
  /** The cover drawing (the article's own choice, else its topic's). */
  art: ArticleArt
  cover: ImageRef | null
  author: { name: string; photo: ImageRef | null } | null
  /** When it was published (an instant), if known. */
  publishedAt: string | null
  minutes: number
  featured: boolean
}

/** Every published article for the blog, newest first. */
export const listBlogArticles = cache(
  cachedQuery('blog-articles', ['content', 'catalog'], async (): Promise<BlogArticle[]> => {
    const { docs } = await (
      await payload()
    ).find({
      collection: 'articles',
      sort: ['-publishedAt', '-createdAt'],
      depth: 2,
      pagination: false,
      select: {
        title: true,
        slug: true,
        excerpt: true,
        topic: true,
        art: true,
        cover: true,
        author: true,
        body: true,
        publishedAt: true,
        featured: true,
      },
      populate: {
        instructors: { name: true, photo: true },
        'article-topics': { name: true, slug: true, art: true },
      },
      ...PUBLIC,
    })
    return docs.flatMap((article) => (article.slug ? [toBlogArticle(article)] : []))
  }),
)

/** An article document as blog data (`author` populated with its photo, depth 2). */
export function toBlogArticle(
  article: Pick<
    Article,
    | 'id'
    | 'slug'
    | 'title'
    | 'excerpt'
    | 'topic'
    | 'art'
    | 'cover'
    | 'author'
    | 'body'
    | 'publishedAt'
    | 'featured'
  >,
): BlogArticle {
  const topic = toArticleTopic(article.topic)
  const author = typeof article.author === 'object' && article.author ? article.author : null
  return {
    id: article.id,
    slug: article.slug ?? '',
    title: article.title,
    excerpt: article.excerpt,
    topic,
    art: article.art ?? topic?.art ?? ARTICLE_ARTS[article.id % ARTICLE_ARTS.length]!,
    cover: imageRef(article.cover),
    author: author ? { name: author.name, photo: imageRef(author.photo) } : null,
    publishedAt: article.publishedAt ?? null,
    minutes: readingMinutes(article.body),
    featured: !!article.featured,
  }
}

export const getArticleBySlug = cache(
  cachedQuery(
    'get-article-by-slug',
    ['content', 'catalog'],
    async (slug: string): Promise<Article | null> => {
      const { docs } = await (
        await payload()
      ).find({
        collection: 'articles',
        where: { slug: { equals: slug } },
        depth: 2,
        limit: 1,
        ...PUBLIC,
      })
      return docs[0] ?? null
    },
  ),
)

/** The home and About words staff edit (D141). Empty fields mean "use the built-in text". */
export const getPageContent = cache(
  cachedQuery(
    'page-content',
    ['content'],
    async (): Promise<PageContent> =>
      (await payload()).findGlobal({ slug: 'page-content', depth: 0, ...PUBLIC }),
  ),
)

export const getPageBySlug = cache(
  cachedQuery('get-page-by-slug', ['content'], async (slug: string): Promise<Page | null> => {
    const { docs } = await (
      await payload()
    ).find({ collection: 'pages', where: { slug: { equals: slug } }, limit: 1, ...PUBLIC })
    return docs[0] ?? null
  }),
)

/** Policy pages for the footer, in title order. */
export const listPolicies = cache(
  cachedQuery(
    'list-policies',
    ['content'],
    async (): Promise<Pick<Page, 'id' | 'title' | 'slug'>[]> => {
      const { docs } = await (
        await payload()
      ).find({
        collection: 'pages',
        where: { kind: { equals: 'policy' } },
        sort: 'title',
        pagination: false,
        select: { title: true, slug: true },
        ...PUBLIC,
      })
      return docs
    },
  ),
)

export const listActiveBanners = cache(
  cachedQuery('list-active-banners', ['content', 'catalog'], async (): Promise<Banner[]> => {
    const { docs } = await (
      await payload()
    ).find({ collection: 'banners', sort: 'order', depth: 1, limit: 3, ...PUBLIC })
    return docs
  }),
)

/** Internship and job openings that are published and still open, newest first (D103). */
export const listOpenOpportunities = cache(
  cachedQuery('list-open-opportunities', ['content'], async (): Promise<Opportunity[]> => {
    const { docs } = await (
      await payload()
    ).find({ collection: 'opportunities', sort: '-createdAt', depth: 1, limit: 12, ...PUBLIC })
    return docs
  }),
)

export const getInstructorBySlug = cache(
  cachedQuery(
    'get-instructor-by-slug',
    ['catalog'],
    async (slug: string): Promise<Instructor | null> => {
      const { docs } = await (
        await payload()
      ).find({
        collection: 'instructors',
        where: { slug: { equals: slug } },
        depth: 1,
        limit: 1,
        ...PUBLIC,
      })
      return docs[0] ?? null
    },
  ),
)

/** Published courses an instructor leads. */
export const listCoursesByInstructor = cache(
  cachedQuery(
    'list-courses-by-instructor',
    ['catalog'],
    async (instructorId: number): Promise<Course[]> => {
      const { docs } = await (
        await payload()
      ).find({
        collection: 'courses',
        where: { instructors: { contains: instructorId } },
        sort: 'title',
        depth: 1,
        pagination: false,
        ...PUBLIC,
      })
      return docs
    },
  ),
)
