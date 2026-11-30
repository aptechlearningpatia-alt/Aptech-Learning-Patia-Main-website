/** Cover illustrations for articles without a photo. */
export const ARTICLE_ARTS = ['path', 'bars', 'network', 'code', 'chat', 'cloud'] as const
export type ArticleArt = (typeof ARTICLE_ARTS)[number]

/** A blog topic (D143, collection `article-topics`): its address part, name and default drawing. */
export type ArticleTopic = { slug: string; name: string; art: ArticleArt | null }

/** A topic document (or its id when not populated) as a topic, or null. */
export function toArticleTopic(
  value:
    | number
    | { slug?: string | null; name: string; art?: ArticleArt | null }
    | null
    | undefined,
): ArticleTopic | null {
  if (!value || typeof value === 'number' || !value.slug) return null
  return { slug: value.slug, name: value.name, art: value.art ?? null }
}
