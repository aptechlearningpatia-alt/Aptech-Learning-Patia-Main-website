import Image from 'next/image'
import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { ArticleArt } from '@/components/blueprint/article-art'
import { SectionHead } from '@/components/blueprint/section-head'
import { createFormat } from '@/i18n/format'
import { todayIn } from '@/lib/time'
import { cn, initials } from '@/lib/utils'
import { getSiteSettings } from '@/modules/catalog/queries'
import { blogHref, blogView, type BlogView } from '@/modules/content/blog'
import type { BlogArticle } from '@/modules/content/queries'
import type { ArticleTopic } from '@/modules/content/topics'

import { BlogMore, BlogMoreProvider, BlogShowing } from './blog-more'

/** A topic's dot (decoration next to the topic's name): the brand accent for every topic (D131). */
export const TOPIC_DOT = 'bg-yellow'

const hidden = (chunks: ReactNode) => <span className="sr-only">{chunks}</span>

/**
 * The white band behind the blog's cards (and "Keep reading" under an
 * article). As the page's last block it runs straight into the footer: it
 * cancels the footer's top margin (`mt-28` in SiteFooter) instead of leaving
 * an empty strip of paper.
 */
export const CARD_BAND = 'border-y border-rule bg-paper-raised py-24 last:-mb-28 last:border-b-0'

const PILL =
  'inline-flex min-h-11 items-center gap-2 rounded-full border-[1.5px] px-4 text-[0.9375rem] font-semibold transition-colors duration-150'

/** A blog card's text helpers: topic name, "2 Nov 2026 · 5 min read". */
async function cardText() {
  const [t, locale, settings] = await Promise.all([
    getTranslations('resources.blog'),
    getLocale(),
    getSiteSettings(),
  ])
  const format = createFormat(locale)
  // Article dates are calendar days in the institute's own zone.
  const zone = settings.defaultTimezone
  return {
    t,
    topicName: (topic: ArticleTopic | null) => topic?.name ?? t('noTopic'),
    meta: (article: BlogArticle) =>
      article.publishedAt
        ? t('meta', {
            date: format.date(todayIn(zone, new Date(article.publishedAt))),
            minutes: article.minutes,
          })
        : t('readTime', { minutes: article.minutes }),
  }
}

/** The author's portrait, or their initials on a plain disc. Decorative (the name is next to it). */
function AuthorFace({ author, size }: { author: BlogArticle['author']; size: 'sm' | 'md' }) {
  if (!author) return null
  const box = size === 'sm' ? 'size-[1.875rem]' : 'size-9'
  return author.photo ? (
    <Image
      src={author.photo.url}
      alt=""
      width={size === 'sm' ? 30 : 36}
      height={size === 'sm' ? 30 : 36}
      className={cn('shrink-0 rounded-full bg-paper-sunken object-cover', box)}
    />
  ) : (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-paper-sunken text-xs font-bold',
        box,
      )}
    >
      {initials(author.name)}
    </span>
  )
}

/** A cover: the uploaded photo, else the article's drawing. Decorative. */
function Cover({
  article,
  sizes,
  fit = 'slice',
}: {
  article: BlogArticle
  sizes: string
  /** How a drawing fills the cover: cropped to fill (cards) or whole (the featured card). */
  fit?: 'meet' | 'slice'
}) {
  return article.cover ? (
    <Image src={article.cover.url} alt="" fill sizes={sizes} className="object-cover" />
  ) : (
    <ArticleArt art={article.art} fit={fit} />
  )
}

/** The topic line of a card: a colour dot and the topic in the mono label style. */
function TopicLine({ topic, name }: { topic: ArticleTopic | null; name: string }) {
  return (
    <span className="annot flex items-center gap-2 text-ink-soft">
      {topic && <span aria-hidden className={cn('size-[0.5625rem] rounded-full', TOPIC_DOT)} />}
      {name}
    </span>
  )
}

/**
 * One article as a blog card: cover, topic, title (the link), excerpt,
 * author and "date · N min read". Also used under an article ("Keep reading").
 */
export async function ArticleTile({
  article,
  heading: Heading = 'h3',
}: {
  article: BlogArticle
  heading?: 'h2' | 'h3'
}) {
  const { topicName, meta } = await cardText()
  return (
    <article className="group relative flex w-full flex-col overflow-hidden rounded-3xl border border-rule bg-paper transition-[translate,box-shadow] duration-200 hover:shadow-lift motion-safe:hover:-translate-y-1.5">
      <div aria-hidden className="relative h-[10.5rem] shrink-0">
        <Cover
          article={article}
          sizes="(min-width: 1240px) 24rem, (min-width: 720px) 50vw, 100vw"
        />
      </div>
      <div className="flex flex-1 flex-col gap-2.5 p-[1.375rem]">
        <TopicLine topic={article.topic} name={topicName(article.topic)} />
        <Heading className="text-[1.375rem] leading-[1.2] tracking-[-0.02em]">
          <Link
            href={`/articles/${article.slug}`}
            className="decoration-2 underline-offset-[0.15em] group-hover:underline after:absolute after:inset-0"
          >
            {article.title}
          </Link>
        </Heading>
        <p className="text-[0.9375rem] leading-[1.55] text-ink-soft">{article.excerpt}</p>
        <p className="mt-auto flex items-center gap-2.5 border-t border-rule pt-4 text-[0.8125rem]">
          <AuthorFace author={article.author} size="sm" />
          <span className="flex-1 font-semibold">{article.author?.name}</span>
          <span className="text-right text-ink-soft">{meta(article)}</span>
        </p>
      </div>
    </article>
  )
}

/** The big first card of the "All" view. */
async function FeaturedArticle({
  article,
  heading: Heading,
}: {
  article: BlogArticle
  heading: 'h2' | 'h3'
}) {
  const { t, topicName, meta } = await cardText()
  return (
    <article className="group relative mb-4 grid overflow-hidden rounded-[1.75rem] border border-rule bg-paper transition-[translate,box-shadow] duration-200 hover:shadow-lift motion-safe:hover:-translate-y-1.5 min-[54rem]:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div aria-hidden className="relative min-h-[18.75rem] min-[54rem]:aspect-[3/2]">
        <Cover article={article} sizes="(min-width: 864px) 40rem, 100vw" fit="meet" />
      </div>
      <div className="flex flex-col gap-3.5 p-[clamp(1.375rem,3vw,2.5rem)]">
        <p className="annot flex items-center gap-2 text-ink-soft">
          <span className="rounded-full bg-yellow px-2.5 py-1 font-medium text-black">
            {t('featured')}
          </span>
          {topicName(article.topic)}
        </p>
        <Heading className="text-title leading-[1.15] tracking-[-0.02em]">
          <Link
            href={`/articles/${article.slug}`}
            className="decoration-2 underline-offset-[0.15em] group-hover:underline after:absolute after:inset-0"
          >
            {article.title}
          </Link>
        </Heading>
        <p className="text-base leading-[1.6] text-ink-soft">{article.excerpt}</p>
        <p className="mt-auto flex items-center gap-3 border-t border-rule pt-4 text-sm">
          <AuthorFace author={article.author} size="md" />
          <span className="flex flex-col">
            {article.author && <span className="font-bold">{article.author.name}</span>}
            <span className="text-ink-soft">{meta(article)}</span>
          </span>
        </p>
      </div>
    </article>
  )
}

/** Cards in the board's grid (as many 300px+ columns as fit). */
async function ArticleGrid({
  articles,
  heading,
  className,
}: {
  articles: BlogArticle[]
  heading: 'h2' | 'h3'
  className?: string
}) {
  return (
    <ul
      className={cn(
        'grid [grid-template-columns:repeat(auto-fit,minmax(min(18.75rem,100%),1fr))] gap-4',
        className,
      )}
    >
      {articles.map((article) => (
        <li key={article.id} className="flex">
          <ArticleTile article={article} heading={heading} />
        </li>
      ))}
    </ul>
  )
}

/**
 * The blog ("Read before you choose.", Resources board, M32): a topic filter
 * whose choice lives in the address (`?topic=`, links, so it works without
 * JavaScript and the back button undoes it), how many articles show, the
 * featured article (All only), the cards and "Show N more articles" (the
 * address `?show=all` lists them all). On /resources it is section `step`
 * with its own h2; on /articles the page's h1 (`#blog-title`) names it.
 */
export async function BlogSection({
  articles,
  topics,
  topic,
  showAll,
  path,
  step,
}: {
  /** Every published article, newest first. */
  articles: BlogArticle[]
  /** Every blog topic, in filter order. */
  topics: ArticleTopic[]
  topic: ArticleTopic | null
  showAll: boolean
  /** The page the filter stays on: `/resources` or `/articles`. */
  path: '/resources' | '/articles'
  /** Section number on /resources; without it the page's h1 is the heading. */
  step?: number
}) {
  const t = await getTranslations('resources.blog')
  const view: BlogView<BlogArticle> = blogView(articles, topic, topics)
  const cardHeading = step === undefined ? 'h2' : 'h3'
  const anchor = 'blog'
  const shownCount = view.shown.length + (view.featured ? 1 : 0)
  const showing = (shown: number) =>
    view.topic
      ? t('showingTopic', { shown, total: view.total, topic: view.topic.name })
      : t('showing', { shown, total: view.total })
  const chip = (current: boolean) =>
    cn(
      PILL,
      current
        ? 'border-ink bg-ink text-paper'
        : 'border-rule text-ink hover:border-ink dark:border-rule-strong',
    )

  return (
    <section id="blog" aria-labelledby="blog-title" className={CARD_BAND}>
      <div className="container-page">
        {step !== undefined && (
          <SectionHead
            id="blog-title"
            step={step}
            label={t('label')}
            title={t('title')}
            aside={<p className="text-[1.0625rem] leading-[1.6]">{t('lede')}</p>}
          />
        )}

        {view.all === 0 ? (
          <p className="rounded-3xl border border-rule bg-paper p-10 text-center text-ink-soft">
            {t('empty')}
          </p>
        ) : (
          <>
            <nav aria-label={t('filterLabel')} className="mb-3.5">
              <ul className="flex flex-wrap gap-2">
                <li>
                  <Link
                    href={blogHref(path, null, { anchor })}
                    scroll={false}
                    aria-current={view.topic === null ? 'page' : undefined}
                    className={chip(view.topic === null)}
                  >
                    {t('all')}{' '}
                    <span className="text-[0.8125rem] font-medium opacity-75">
                      {t.rich('count', { count: view.all, hidden })}
                    </span>
                  </Link>
                </li>
                {view.topics.map(({ topic: option, count }) => (
                  <li key={option.slug}>
                    <Link
                      href={blogHref(path, option, { anchor })}
                      scroll={false}
                      aria-current={view.topic?.slug === option.slug ? 'page' : undefined}
                      className={chip(view.topic?.slug === option.slug)}
                    >
                      <span
                        aria-hidden
                        className={cn('size-[0.5625rem] rounded-full', TOPIC_DOT)}
                      />
                      {option.name}{' '}
                      <span className="text-[0.8125rem] font-medium opacity-75">
                        {t.rich('count', { count, hidden })}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            <BlogMoreProvider resetKey={view.topic?.slug ?? 'all'} initiallyExpanded={showAll}>
              <BlogShowing
                collapsed={showing(shownCount)}
                expanded={showing(shownCount + view.more.length)}
                className="mb-7 text-sm text-ink-soft"
              />
              {view.featured && <FeaturedArticle article={view.featured} heading={cardHeading} />}
              {view.shown.length > 0 ? (
                <ArticleGrid articles={view.shown} heading={cardHeading} />
              ) : (
                <p className="rounded-3xl border border-rule bg-paper p-10 text-center text-ink-soft">
                  {t('emptyTopic')}{' '}
                  <Link
                    href={blogHref(path, null, { anchor })}
                    scroll={false}
                    className="font-bold text-ink underline underline-offset-[0.18em]"
                  >
                    {t('showAll')}
                  </Link>
                </p>
              )}
              {view.more.length > 0 && (
                <BlogMore
                  href={blogHref(path, null, { showAll: true, anchor: 'more-articles' })}
                  label={t('more', { count: view.more.length })}
                  buttonClassName={cn(
                    PILL,
                    'min-h-[3.25rem] border-ink bg-paper-raised px-7 text-base hover:bg-paper',
                  )}
                >
                  <ArticleGrid articles={view.more} heading={cardHeading} className="mt-4" />
                </BlogMore>
              )}
            </BlogMoreProvider>
          </>
        )}
      </div>
    </section>
  )
}
