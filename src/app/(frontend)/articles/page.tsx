import type { Metadata } from 'next'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { Community } from '@/components/home/community'
import { BlogSection } from '@/components/resources/blog'
import { getSiteSettings } from '@/modules/catalog/queries'
import { blogHref, parseTopicParam, SHOW_ALL_PARAM } from '@/modules/content/blog'
import { listArticleTopics, listBlogArticles } from '@/modules/content/queries'

export async function generateMetadata({
  searchParams,
}: PageProps<'/articles'>): Promise<Metadata> {
  const [query, t, topics] = await Promise.all([
    searchParams,
    getTranslations('articles'),
    listArticleTopics(),
  ])
  const topic = parseTopicParam(query.topic, topics)
  if (!topic) {
    return {
      title: t('metaTitle'),
      description: t('metaDescription'),
      alternates: { canonical: '/articles' },
    }
  }
  const name = topic.name
  return {
    title: t('metaTopicTitle', { topic: name }),
    description: t('metaTopicDescription', { topic: name }),
    alternates: { canonical: blogHref('/articles', topic) },
  }
}

/** The boards wrap headings and text plainly (the site's default balances headings). */
const PLAIN_WRAP = 'block [&_:is(h1,h2,h3,p)]:text-wrap'

/**
 * The blog on its own (M32): the Resources board's blog section under a
 * page intro, then the WhatsApp community. `?topic=` filters it and
 * `?show=all` lists every article; each topic has its own title and
 * canonical address.
 */
export default async function ArticlesPage({ searchParams }: PageProps<'/articles'>) {
  const [query, articles, topics, settings, t, tb] = await Promise.all([
    searchParams,
    listBlogArticles(),
    listArticleTopics(),
    getSiteSettings(),
    getTranslations('articles'),
    getTranslations('resources.blog'),
  ])
  const community = settings.whatsappCommunityUrl

  return (
    <div className={PLAIN_WRAP}>
      <section className="pt-10 pb-14">
        <div className="container-page flex flex-col gap-[1.375rem]">
          <nav aria-label={t('breadcrumb.label')}>
            <ol className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
              <li>
                <Link
                  href="/"
                  className="font-semibold text-ink underline underline-offset-[0.18em]"
                >
                  {t('breadcrumb.home')}
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li>
                <Link
                  href="/resources"
                  className="font-semibold text-ink underline underline-offset-[0.18em]"
                >
                  {t('breadcrumb.resources')}
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li>
                <span aria-current="page">{t('breadcrumb.blog')}</span>
              </li>
            </ol>
          </nav>
          <div className="flex flex-col gap-[1.375rem] pt-6 motion-safe:animate-rise">
            <p className="annot text-ink-soft">{tb('label')}</p>
            <h1 id="blog-title" className="max-w-[65rem] text-h1 leading-[1.15]">
              {tb('title')}
            </h1>
            <p className="max-w-[42.5rem] text-lg leading-[1.6] text-ink-soft">{tb('lede')}</p>
          </div>
        </div>
      </section>

      <BlogSection
        articles={articles}
        topics={topics}
        topic={parseTopicParam(query.topic, topics)}
        showAll={query.show === SHOW_ALL_PARAM}
        path="/articles"
      />

      {community && (
        <Community
          url={community}
          instituteName={settings.instituteName}
          copy="resources.community"
          className="pt-24"
        />
      )}
    </div>
  )
}
