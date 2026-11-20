/** What an article is about. Each topic has its own colour dot on cards. */
export const ARTICLE_TOPICS = [
  'career_guide',
  'interview_prep',
  'data',
  'ai',
  'full_stack',
  'cloud_devops',
] as const
export type ArticleTopic = (typeof ARTICLE_TOPICS)[number]

/** Admin labels for the topics (public pages use the message catalog). */
export const ARTICLE_TOPIC_LABELS: Record<ArticleTopic, string> = {
  career_guide: 'Career guide',
  interview_prep: 'Interview prep',
  data: 'Data',
  ai: 'AI',
  full_stack: 'Full stack',
  cloud_devops: 'Cloud & DevOps',
}

/** Cover illustrations for articles without a photo. */
export const ARTICLE_ARTS = ['path', 'bars', 'network', 'code', 'chat', 'cloud'] as const
export type ArticleArt = (typeof ARTICLE_ARTS)[number]
