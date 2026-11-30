import { peoplePagesShown } from '@/modules/content/visibility'
import { notFoundMetadata } from '@/i18n/metadata'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { Chip } from '@/components/blueprint/chip'
import { storyInitials, storyName } from '@/components/site/story-note'
import {
  FilteredMentor,
  FilteredStory,
  NoStoriesForFilter,
  StoryFilterButtons,
  type StoryFilterOption,
  StoryFilterProvider,
} from '@/components/stories/story-filter'
import { Button } from '@/components/ui/button'
import { imageRef } from '@/lib/media'
import type { ProgrammeSummary } from '@/modules/catalog/programmes'
import type { MentorCard } from '@/modules/catalog/queries'
import { getSiteSettings, listProgrammeMentors, listProgrammes } from '@/modules/catalog/queries'
import { listStories } from '@/modules/content/queries'
import type { Story } from '@/payload-types'
import { contactLinks } from '@/components/site/contact-links'

export async function generateMetadata(): Promise<Metadata> {
  if (!(await peoplePagesShown())) return notFoundMetadata()
  const t = await getTranslations('stories')
  return { title: t('title'), description: t('metaDescription') }
}

/** The boards wrap headings and text plainly (the site's default balances headings). */
const PLAIN_WRAP = 'block [&_:is(h1,h2,h3,p)]:text-wrap'

const courseId = (story: Story) =>
  (typeof story.course === 'object' ? story.course?.id : story.course) ?? null

/**
 * One learner story as the board's wide card: their portrait (only with
 * consent to show it; otherwise their initials on the programme's colour),
 * programme · level · batch, the headline, their name (initials without
 * consent), before / now, the story in their words, what they built, and
 * their video only with consent. Sample stories carry the "Sample story" chip.
 */
async function StoryContent({
  story,
  programme,
  titleId,
  first,
}: {
  story: Story
  programme: ProgrammeSummary | null
  titleId: string
  /** The first story on the page: its photo is the largest thing in view, so it loads at once. */
  first: boolean
}) {
  const [t, tl] = await Promise.all([getTranslations('stories'), getTranslations('labels')])
  const course = typeof story.course === 'object' ? story.course : null
  const name = storyName(story)
  const photo = story.consent?.photo ? imageRef(story.photo) : null
  const facts = [
    programme?.title ?? course?.title,
    story.level && tl(`level.${story.level}`),
    story.batchType && t('batch', { type: tl(`batchType.${story.batchType}`) }),
  ].filter(Boolean)
  const box = 'bg-paper dark:bg-paper-sunken group-[.on-black]:bg-paper-sunken'
  return (
    <>
      <div
        data-tone={programme?.tone}
        className="relative min-h-[23.75rem] flex-[1_1_23.75rem] bg-tone-wash"
      >
        {photo ? (
          <Image
            src={photo.url}
            alt=""
            fill
            loading={first ? 'eager' : undefined}
            sizes="(min-width: 1024px) 34rem, 100vw"
            className="object-cover object-[center_30%]"
          />
        ) : (
          <span
            aria-hidden
            className="absolute inset-0 flex items-center justify-center font-display text-[clamp(6rem,14vw,10rem)] leading-none font-bold tracking-[-0.025em] text-tone-deep"
          >
            {storyInitials(story.learnerName)}
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-[1.4_1_27.5rem] flex-col gap-4 p-[clamp(1.5rem,3vw,2.75rem)]">
        <div className="flex flex-col items-start gap-2.5">
          {facts.length > 0 && (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-ink-soft">
              {programme && (
                <span
                  aria-hidden
                  data-tone={programme.tone}
                  className="size-2.5 shrink-0 rounded-full bg-tone"
                />
              )}
              {facts.map((fact, i) => (
                <span key={i} className="flex items-center gap-2">
                  {fact}
                  {i < facts.length - 1 && <span aria-hidden>·</span>}
                </span>
              ))}
            </p>
          )}
          {story.isSample && <Chip tone="dashed">{t('sample')}</Chip>}
        </div>
        <h2 id={titleId} className="text-title leading-[1.15]">
          {story.headline}
        </h2>
        <p className="text-[1.0625rem] font-bold">{name}</p>
        <dl className={`flex flex-col gap-2.5 rounded-[1.125rem] p-[1.125rem] ${box}`}>
          <div className="flex items-baseline gap-3">
            <dt className="annot w-[3.75rem] shrink-0 text-ink-soft">{t('before')}</dt>
            <dd className="text-[0.9375rem] leading-[1.45]">{story.startingPoint}</dd>
          </div>
          {story.outcome && (
            <div className="flex items-baseline gap-3">
              <dt className="annot w-[3.75rem] shrink-0 text-ink-soft">{t('now')}</dt>
              <dd className="text-[0.9375rem] leading-[1.45] font-semibold">{story.outcome}</dd>
            </div>
          )}
        </dl>
        <blockquote className="text-[1.0625rem] leading-[1.6]">
          <p>{t('quote', { quote: story.story })}</p>
        </blockquote>
        {story.project && (
          <p className="flex flex-wrap items-center gap-2">
            <span className="annot text-ink-soft">{t('built')}</span>
            <span className={`rounded-full px-3 py-1.5 text-sm font-semibold ${box}`}>
              {story.project}
            </span>
          </p>
        )}
        {story.videoUrl && story.consent?.video && (
          <a
            href={story.videoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-auto self-start text-[0.9375rem] font-bold underline decoration-2 underline-offset-[0.2em]"
          >
            {t('watch', { name })}
          </a>
        )}
      </div>
    </>
  )
}

/** Code lines on the laptop's screen: indent, length and programme colour. */
const CODE_LINES = [
  { x: 0, w: 46, tone: 'violet' },
  { x: 12, w: 92, tone: null },
  { x: 12, w: 64, tone: 'teal' },
  { x: 24, w: 110, tone: null },
  { x: 24, w: 52, tone: 'coral' },
  { x: 12, w: 80, tone: 'sky' },
  { x: 0, w: 30, tone: null },
] as const

/**
 * The "Start your own story" picture: a laptop with code in the programme
 * colours and a yellow cursor (the board's photo is someone else's, CC BY-SA).
 */
function LaptopArt() {
  return (
    <svg viewBox="0 0 320 214" aria-hidden className="w-[min(82%,21rem)]">
      <rect
        x={42}
        y={8}
        width={236}
        height={160}
        rx={12}
        className="fill-paper stroke-ink/25"
        strokeWidth={2}
      />
      <g className="fill-ink/25">
        <circle cx={62} cy={26} r={4} />
        <circle cx={76} cy={26} r={4} />
        <circle cx={90} cy={26} r={4} />
      </g>
      <g transform="translate(66 46)">
        {CODE_LINES.map((line, i) => (
          <rect
            key={i}
            data-tone={line.tone ?? undefined}
            x={line.x}
            y={i * 15}
            width={line.w}
            height={7}
            rx={3.5}
            className={line.tone ? 'fill-tone' : 'fill-ink/35'}
          />
        ))}
        <rect x={38} y={88} width={4} height={14} rx={1} className="fill-yellow" />
      </g>
      <path
        d="M8 176h304l-18 26a8 8 0 0 1-6.6 3.5H32.6a8 8 0 0 1-6.6-3.5z"
        className="fill-ink/30"
      />
      <rect x={136} y={176} width={48} height={6} rx={3} className="fill-paper" />
    </svg>
  )
}

/** A mentor's card: portrait, name, role and years, their programme and their own words. */
async function MentorQuote({ mentor }: { mentor: MentorCard }) {
  const t = await getTranslations('stories')
  return (
    <article
      data-tone={mentor.programme.tone}
      className="reveal mentor-card relative flex w-full flex-col gap-4 overflow-hidden rounded-3xl border border-rule bg-paper-raised p-6"
    >
      <span aria-hidden className="absolute inset-x-0 top-0 h-1.5 bg-tone" />
      <div className="flex items-center gap-3.5">
        <span className="relative size-[3.75rem] shrink-0 overflow-hidden rounded-full bg-tone-wash ring-2 ring-tone ring-offset-2 ring-offset-paper-raised">
          {mentor.photo ? (
            <Image src={mentor.photo.url} alt="" fill sizes="60px" className="object-cover" />
          ) : (
            <span
              aria-hidden
              className="flex size-full items-center justify-center font-display text-lg font-bold text-tone-deep"
            >
              {storyInitials(mentor.name)}
            </span>
          )}
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="font-sans text-base font-bold tracking-normal">{mentor.name}</h3>
          <p className="text-[0.8125rem] text-ink-soft">
            {mentor.years != null
              ? t('mentors.years', { role: mentor.headline, years: mentor.years })
              : mentor.headline}
          </p>
        </div>
      </div>
      <p className="flex items-center gap-2 text-[0.8125rem] font-semibold text-ink-soft">
        <span
          aria-hidden
          data-tone={mentor.programme.tone}
          className="size-[0.5625rem] shrink-0 rounded-full bg-tone"
        />
        {mentor.programme.title}
      </p>
      {mentor.quote && (
        <blockquote className="relative pl-1 text-[0.9375rem] leading-[1.6]">
          <span aria-hidden className="block font-display text-5xl leading-none text-tone-deep">
            “
          </span>
          <p>{t('quote', { quote: mentor.quote })}</p>
        </blockquote>
      )}
    </article>
  )
}

/**
 * Success stories ("Stories" board, M31): published learner stories (every
 * one carries the learner's recorded consent; name and photo only with
 * consent for each, sample stories marked), a programme filter, what the
 * mentors look for, and the ways to start or share a story. Each story keeps
 * the `#story-<id>` anchor the home and programme pages link to. No figures,
 * prices or promises.
 */
export default async function StoriesPage() {
  if (!(await peoplePagesShown())) notFound()
  const [stories, programmes, mentors, settings, t, tn] = await Promise.all([
    listStories(),
    listProgrammes(),
    listProgrammeMentors(),
    getSiteSettings(),
    getTranslations('stories'),
    getTranslations('nav'),
  ])
  const programmeOf = (story: Story) => programmes.find((p) => p.id === courseId(story)) ?? null
  const options: StoryFilterOption[] = [
    { id: 'all', name: t('allProgrammes'), tone: null },
    ...programmes.map((p) => ({ id: p.slug, name: p.title, tone: p.tone })),
  ]
  const showFilter = stories.length > 0 && programmes.length > 1

  return (
    <StoryFilterProvider
      stories={stories.map((story) => programmeOf(story)?.slug ?? null)}
      mentors={mentors.map((mentor) => mentor.programme.slug)}
    >
      <div className={PLAIN_WRAP}>
        <section aria-labelledby="stories-title" className="on-black relative overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute inset-0">
            {programmes.slice(0, 3).map((p, i) => (
              <span key={p.slug} data-tone={p.tone} className={`hero-orb hero-orb-${i + 1}`} />
            ))}
          </div>
          <div className="relative container-page flex flex-col gap-[1.375rem] pt-16 pb-10">
            <p className="annot text-yellow">{t('label')}</p>
            <h1 id="stories-title" className="max-w-[62.5rem] text-h1">
              {t.rich('heading', {
                mark: (chunks) => <span className="text-yellow">{chunks}</span>,
              })}
            </h1>
            <p className="max-w-[43.75rem] text-lg leading-[1.6] text-ink/80">{t('lede')}</p>
            {mentors.length > 0 && (
              <ul aria-label={t('mentorsStrip')} className="flex flex-wrap gap-3 pt-2">
                {mentors.map((mentor, i) => (
                  <li
                    key={mentor.id}
                    data-tone={mentor.programme.tone}
                    className="paths-bob flex items-center gap-3 rounded-full border border-[color-mix(in_srgb,var(--tone)_55%,transparent)] bg-paper-raised py-1.5 pr-4 pl-1.5"
                    style={{ animationDelay: `${-i * 1.1}s` }}
                  >
                    <span className="flex size-9 items-center justify-center rounded-full bg-tone text-sm font-bold text-tone-ink">
                      {storyInitials(mentor.name)}
                    </span>
                    <span className="flex flex-col text-left leading-tight">
                      <span className="text-sm font-semibold">{mentor.name}</span>
                      <span className="text-xs text-ink/70">{mentor.programme.title}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {stories.length > 0 && (
            <div aria-hidden className="relative overflow-hidden border-t border-rule py-4">
              <div className="paths-ticker font-display text-lg font-semibold whitespace-nowrap text-ink/75">
                {[...stories, ...stories].map((story, i) => (
                  <span key={`${story.id}-${i}`} className="inline-flex items-center gap-3">
                    <span className="size-2 rounded-[3px] bg-yellow" />“{story.headline}”
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
        {showFilter && (
          <div className="container-page pt-10 pb-6">
            <StoryFilterButtons options={options} label={t('filterLabel')} />
          </div>
        )}

        <section aria-label={t('listLabel')} className="pb-24">
          <div className="container-page flex flex-col gap-4">
            {stories.length > 0 ? (
              <ul className="flex flex-col gap-4">
                {stories.map((story, index) => {
                  const programme = programmeOf(story)
                  const id = `story-${story.id}`
                  return (
                    <FilteredStory key={story.id} id={id} index={index}>
                      <StoryContent
                        story={story}
                        programme={programme}
                        titleId={`${id}-title`}
                        first={index === 0}
                      />
                    </FilteredStory>
                  )
                })}
              </ul>
            ) : (
              <div className="flex flex-col gap-2.5 rounded-[1.75rem] border-[1.5px] border-dashed border-rule bg-paper-raised p-8">
                <p className="font-display text-[1.625rem] leading-[1.1] font-bold tracking-[-0.02em]">
                  {t('emptyTitle')}
                </p>
                <p className="max-w-[40rem] leading-[1.6] text-ink-soft">{t('empty')}</p>
              </div>
            )}
            {showFilter && <NoStoriesForFilter options={options} />}
          </div>
        </section>

        {mentors.length > 0 && (
          <section aria-labelledby="mentors-title" className="pb-24">
            <div className="container-page flex flex-col gap-7">
              <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
                <div className="flex flex-col gap-3">
                  <p className="annot text-ink-soft">{t('mentors.label')}</p>
                  <h2 id="mentors-title" className="text-h2 leading-[1.15]">
                    {t('mentors.title')}
                  </h2>
                </div>
                <p className="max-w-[28.75rem] flex-[1_1_20rem] leading-[1.6] text-ink-soft">
                  {t('mentors.lede')}
                </p>
              </div>
              <ul className="grid [grid-template-columns:repeat(auto-fill,minmax(min(100%,16.25rem),1fr))] gap-4">
                {mentors.map((mentor) => (
                  <FilteredMentor key={mentor.id} programme={mentor.programme.slug}>
                    <MentorQuote mentor={mentor} />
                  </FilteredMentor>
                ))}
              </ul>
            </div>
          </section>
        )}

        <section className="pb-24">
          <div className="container-page flex flex-wrap gap-4">
            <div className="flex min-w-0 flex-[2_1_37.5rem] flex-wrap overflow-hidden rounded-[1.75rem] bg-yellow text-black">
              <div className="on-black relative flex min-h-[17.5rem] flex-[1_1_18.75rem] items-center justify-center bg-paper-raised">
                <LaptopArt />
              </div>
              <div className="flex flex-[1_1_18.75rem] flex-col justify-center gap-3.5 p-8">
                <h2 className="text-[1.875rem] leading-[1.1]">{t('start.title')}</h2>
                <p className="leading-[1.6]">{t('start.lede')}</p>
                <Button
                  asChild
                  size="lg"
                  className="on-black self-start bg-paper text-ink hover:bg-paper-sunken focus-visible:outline-black"
                >
                  <Link href={contactLinks.advisor()}>{tn('advisor')}</Link>
                </Button>
              </div>
            </div>
            <div className="flex flex-[1_1_21.25rem] flex-col justify-center gap-3.5 rounded-[1.75rem] border border-rule bg-paper-raised p-8">
              <h2 className="text-[1.875rem] leading-[1.1]">
                {t('share.title', { name: settings.instituteName })}
              </h2>
              <p className="leading-[1.6] text-ink-soft">{t('share.lede')}</p>
              <Button asChild size="lg" variant="outline" className="self-start border-ink">
                <Link href="/contact">{t('share.cta')}</Link>
              </Button>
            </div>
          </div>
        </section>
      </div>
    </StoryFilterProvider>
  )
}
