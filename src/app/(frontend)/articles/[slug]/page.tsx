import { ArrowRight } from 'lucide-react'
import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'

import { ArticleArt } from '@/components/blueprint/article-art'
import { RichText } from '@/components/content/rich-text'
import { Community } from '@/components/home/community'
import { ArticleTile, CARD_BAND, TOPIC_DOT } from '@/components/resources/blog'
import { createFormat } from '@/i18n/format'
import { notFoundMetadata } from '@/i18n/metadata'
import { todayIn } from '@/lib/time'
import { cn, initials } from '@/lib/utils'
import { courseHref, isProgramme } from '@/modules/catalog/programmes'
import { getSiteSettings } from '@/modules/catalog/queries'
import { blogHref } from '@/modules/content/blog'
import { getArticleBySlug, listBlogArticles, toBlogArticle } from '@/modules/content/queries'
import type { Course, Instructor } from '@/payload-types'

export async function generateMetadata({
  params,
}: PageProps<'/articles/[slug]'>): Promise<Metadata> {
  const article = await getArticleBySlug((await params).slug)
  if (!article) return notFoundMetadata()
  const title = article.seo?.metaTitle || article.title
  const description = article.seo?.metaDescription || article.excerpt
  const author = typeof article.author === 'object' && article.author ? article.author.name : null
  return {
    title,
    description,
    alternates: { canonical: `/articles/${article.slug}` },
    ...(author ? { authors: [{ name: author }] } : {}),
    openGraph: {
      type: 'article',
      title,
      description,
      modifiedTime: article.updatedAt,
      publishedTime: article.publishedAt ?? undefined,
      ...(author ? { authors: [author] } : {}),
    },
  }
}

/** Articles under one: same topic first, then the newest others. */
const KEEP_READING = 3

/** Article dates are calendar days in India time (the institute's zone). */
const DATE_ZONE = 'Asia/Kolkata'

/** The boards wrap headings and text plainly (the site's default balances headings). */
const PLAIN_WRAP = 'block [&_:is(h1,h2,h3,p)]:text-wrap'

const CRUMB = 'font-semibold text-ink underline underline-offset-[0.18em]'

/**
 * One article in the new look (M32): topic, title, excerpt and byline (author,
 * date, read time), the cover, the text, the programmes it relates to, a way
 * to the free roadmaps, three more articles to keep reading and the WhatsApp
 * community (when Site settings have its link).
 */
export default async function ArticlePage({ params }: PageProps<'/articles/[slug]'>) {
  const article = await getArticleBySlug((await params).slug)
  if (!article) notFound()
  const [locale, t, tb, articles, settings] = await Promise.all([
    getLocale(),
    getTranslations('articles'),
    getTranslations('resources.blog'),
    listBlogArticles(),
    getSiteSettings(),
  ])
  const format = createFormat(locale)
  const day = (iso: string) => format.date(todayIn(DATE_ZONE, new Date(iso)))
  const card = toBlogArticle(article)
  const author = typeof article.author === 'object' ? (article.author as Instructor | null) : null
  // Programmes only: older single-level courses are retired from the public site (D98).
  const related = (article.relatedCourses ?? []).filter(
    (c): c is Course => typeof c === 'object' && isProgramme(c),
  )
  const published = article.publishedAt ? day(article.publishedAt) : null
  const updated = day(article.updatedAt)
  const others = articles.filter((a) => a.id !== article.id)
  const more = [
    ...others.filter((a) => card.topic && a.topic === card.topic),
    ...others.filter((a) => !card.topic || a.topic !== card.topic),
  ].slice(0, KEEP_READING)
  const community = settings.whatsappCommunityUrl

  return (
    <div className={PLAIN_WRAP}>
      <article aria-labelledby="article-title" className="container-page pt-10 pb-16">
        <header className="flex max-w-[56rem] flex-col gap-[1.375rem]">
          <nav aria-label={t('breadcrumb.label')}>
            <ol className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
              <li>
                <Link href="/" className={CRUMB}>
                  {t('breadcrumb.home')}
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li>
                <Link href="/articles" className={CRUMB}>
                  {t('breadcrumb.blog')}
                </Link>
              </li>
              {card.topic && (
                <>
                  <li aria-hidden>/</li>
                  <li>
                    <Link href={blogHref('/articles', card.topic)} className={CRUMB}>
                      {tb(`topic.${card.topic}`)}
                    </Link>
                  </li>
                </>
              )}
            </ol>
          </nav>
          <div className="flex flex-col gap-[1.375rem] pt-6 motion-safe:animate-rise">
            <p className="annot flex items-center gap-2 text-ink-soft">
              {card.topic && (
                <span
                  aria-hidden
                  className={cn('size-[0.5625rem] rounded-full', TOPIC_DOT[card.topic])}
                />
              )}
              {card.topic ? tb(`topic.${card.topic}`) : tb('noTopic')}
            </p>
            <h1 id="article-title" className="text-h1 leading-[1.15]">
              {article.title}
            </h1>
            <p className="max-w-[42.5rem] text-lg leading-[1.6] text-ink-soft">{article.excerpt}</p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-rule pt-5 text-sm">
              {author && (
                <p className="flex items-center gap-3">
                  {card.author?.photo ? (
                    <Image
                      src={card.author.photo.url}
                      alt=""
                      width={44}
                      height={44}
                      className="size-11 shrink-0 rounded-full bg-paper-sunken object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-paper-sunken text-sm font-bold"
                    >
                      {initials(author.name)}
                    </span>
                  )}
                  <span className="flex flex-col">
                    <span className="font-bold">{t('by', { name: author.name })}</span>
                    {author.headline && <span className="text-ink-soft">{author.headline}</span>}
                  </span>
                </p>
              )}
              <p className="text-ink-soft">
                {published && article.publishedAt && (
                  <time dateTime={article.publishedAt}>{t('published', { date: published })}</time>
                )}
                {published && ' · '}
                {tb('readTime', { minutes: card.minutes })}
                {published !== updated && (
                  <>
                    {' · '}
                    <time dateTime={article.updatedAt}>{t('updated', { date: updated })}</time>
                  </>
                )}
              </p>
            </div>
          </div>
        </header>

        <div
          aria-hidden
          className="relative mt-10 h-[13.5rem] overflow-hidden rounded-[1.75rem] border border-rule sm:h-[18rem] lg:h-[21rem]"
        >
          {card.cover ? (
            <Image
              src={card.cover.url}
              alt=""
              fill
              priority
              sizes="(min-width: 1240px) 74rem, 100vw"
              className="object-cover"
            />
          ) : (
            <ArticleArt art={card.art} />
          )}
        </div>

        <div className="mt-12 grid gap-14 lg:grid-cols-[minmax(0,42.5rem)_minmax(0,20rem)] lg:justify-between">
          <div className="text-[1.0625rem] leading-[1.75]">
            <RichText data={article.body} />
          </div>

          {(author || related.length > 0) && (
            <aside className="flex flex-col gap-6 self-start lg:sticky lg:top-28">
              {author && (
                <section
                  aria-labelledby="author-title"
                  className="flex flex-col gap-3.5 rounded-3xl border border-rule bg-paper-raised p-6"
                >
                  <h2 id="author-title" className="annot text-ink-soft">
                    {t('writtenBy')}
                  </h2>
                  <p className="flex items-center gap-3">
                    {card.author?.photo ? (
                      <Image
                        src={card.author.photo.url}
                        alt=""
                        width={52}
                        height={52}
                        className="size-[3.25rem] shrink-0 rounded-full bg-paper-sunken object-cover"
                      />
                    ) : (
                      <span
                        aria-hidden
                        className="inline-flex size-[3.25rem] shrink-0 items-center justify-center rounded-full bg-paper-sunken font-bold"
                      >
                        {initials(author.name)}
                      </span>
                    )}
                    <span className="flex flex-col">
                      <span className="font-display text-lg leading-tight font-bold tracking-[-0.02em]">
                        {author.name}
                      </span>
                      {author.headline && (
                        <span className="text-sm text-ink-soft">{author.headline}</span>
                      )}
                    </span>
                  </p>
                  {author.bio && (
                    <p className="line-clamp-5 text-[0.9375rem] leading-[1.6] text-ink-soft">
                      {author.bio}
                    </p>
                  )}
                </section>
              )}
              {related.length > 0 && (
                <section aria-labelledby="related-title" className="flex flex-col gap-3.5">
                  <h2 id="related-title" className="annot text-ink-soft">
                    {t('related')}
                  </h2>
                  <ul className="flex flex-wrap gap-2">
                    {related.map((course) => (
                      <li key={course.id}>
                        <Link
                          href={courseHref(course)}
                          data-tone={course.tone ?? undefined}
                          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-rule bg-paper-raised px-[1.125rem] text-[0.9375rem] font-semibold transition-colors duration-150 hover:border-ink"
                        >
                          {course.tone && (
                            <span aria-hidden className="size-[0.5625rem] rounded-full bg-tone" />
                          )}
                          {course.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </aside>
          )}
        </div>
      </article>

      <div className="container-page pb-24">
        <div className="flex flex-wrap items-center justify-between gap-5 rounded-3xl bg-yellow px-7 py-6 text-black">
          <div className="flex max-w-[40rem] flex-col gap-1">
            <p className="font-display text-[clamp(1.25rem,2.2vw,1.75rem)] leading-[1.1] font-bold tracking-[-0.02em]">
              {t('roadmap.title')}
            </p>
            <p className="text-[0.9375rem]">{t('roadmap.lede')}</p>
          </div>
          <Link
            href="/resources#roadmaps"
            className="on-black inline-flex min-h-[3.375rem] items-center justify-center rounded-full px-7 font-semibold transition-[translate] duration-150 motion-safe:hover:-translate-y-0.5"
          >
            {t('roadmap.action')}
          </Link>
        </div>
      </div>

      {more.length > 0 && (
        <section aria-labelledby="keep-reading-title" className={CARD_BAND}>
          <div className="container-page">
            <div className="mb-10 flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
              <h2 id="keep-reading-title" className="text-h2">
                {t('keepReading')}
              </h2>
              <Link
                href="/articles"
                className="inline-flex items-center gap-1.5 font-semibold underline decoration-2 underline-offset-[0.2em]"
              >
                {t('allArticles')}
                <ArrowRight aria-hidden className="size-4" />
              </Link>
            </div>
            <ul className="grid [grid-template-columns:repeat(auto-fit,minmax(min(18.75rem,100%),1fr))] gap-4">
              {more.map((other) => (
                <li key={other.id} className="flex">
                  <ArticleTile article={other} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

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
