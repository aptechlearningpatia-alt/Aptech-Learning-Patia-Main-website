import config from '@payload-config'
import { ArrowLeft, ArrowRight, Check, Play } from 'lucide-react'
import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'
import { cache, type CSSProperties, type ReactNode } from 'react'

import { CARD_CLASS } from '@/components/dashboard/card'
import { LearnerHeader } from '@/components/learner/learner-header'
import { HELP_PATH } from '@/components/learner/learner-links'
import { DoubtsPanel } from '@/components/lesson/doubts-panel'
import { LessonDoneButton } from '@/components/lesson/lesson-done'
import { AssignmentPanel, NotesPanel, ResourcesPanel } from '@/components/lesson/lesson-panels'
import { ChapterList, LessonPlayer, LessonPlayerProvider } from '@/components/lesson/lesson-player'
import { LessonTabs } from '@/components/lesson/lesson-tabs'
import { Button } from '@/components/ui/button'
import { createFormat } from '@/i18n/format'
import { notFoundMetadata } from '@/i18n/metadata'
import { DEFAULT_TIMEZONE, todayIn } from '@/lib/time'
import { cn, initials } from '@/lib/utils'
import { getCurrentUser, requireUser } from '@/modules/accounts/current-user'
import { programmeHref } from '@/modules/catalog/programmes'
import { lessonDoubts } from '@/modules/learning/doubts'
import { getLessonMaterials } from '@/modules/learning/lesson-materials'
import {
  getLessonPage,
  issuePlayback,
  type LessonBatchContext,
  lessonBatchContext,
  type LessonLink,
  type LessonPage,
} from '@/modules/learning/lessons'
import { lessonPath, lessonProgress, mayAskDoubt } from '@/modules/learning/rules'
import { instalmentsPath } from '@/modules/payments/instalments'

type Props = PageProps<'/dashboard/lessons/[id]'>

/** The signed-in viewer's lesson, once per request (metadata + page). Never cached across viewers. */
const loadLesson = cache(async (id: string) => {
  const user = await getCurrentUser()
  if (!user || !/^\d+$/.test(id)) return null
  return getLessonPage(await getPayload({ config }), user, Number(id))
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params
  const page = await loadLesson(id)
  if (!page || page.access === 'none') return notFoundMetadata()
  const t = await getTranslations('meta')
  return {
    title: t('lesson', {
      lesson: page.lesson.title,
      programme: page.course.shortName || page.course.title,
    }),
    robots: { index: false },
    referrer: 'no-referrer',
  }
}

const ROW_LINK =
  'inline-flex min-h-11 items-center gap-2 rounded-[1.375rem] border border-rule bg-paper-raised px-4 py-2 text-left text-sm leading-[1.3] font-semibold transition-[transform,border-color] duration-150 hover:-translate-y-0.5 hover:border-ink max-sm:text-[0.8125rem]'

/**
 * A recorded lesson (M29, NX-Lesson board's video part): the player with its
 * chapters and the viewer's moving watermark, previous / next, what the lesson
 * covers, the learner's mentor and next class, and the phase's lessons. The
 * playback link is issued here per request after the access check (and again
 * by the playback route when it runs out); paused (overdue instalment) and
 * closed recordings show why instead of a player.
 */
export default async function LessonRoute({ params }: Props) {
  const { id } = await params
  const user = await requireUser(lessonPath(id))
  const page = await loadLesson(id)
  if (!page || page.access === 'none') notFound()
  const payload = await getPayload({ config })
  const now = new Date()
  const [initial, side, materials, doubts, locale, t, tl] = await Promise.all([
    page.access === 'watch' ? issuePlayback(payload, user, page.lesson.id, now) : null,
    page.enrolment ? lessonBatchContext(payload, user, page.enrolment.batchId, now) : null,
    getLessonMaterials(payload, user, page.lesson.id, page.enrolment?.id ?? null, now),
    lessonDoubts(payload, user, page.lesson.id),
    getLocale(),
    getTranslations('lesson'),
    getTranslations('learner'),
  ])
  const format = createFormat(locale)
  const { lesson, course, phase, enrolment } = page
  const playback = initial?.ok ? initial.playback : null
  const zone = user.timezone || side?.timezone || DEFAULT_TIMEZONE
  const length = (seconds: number) =>
    t('length', { minutes: Math.round(seconds / 60), seconds: Math.round(seconds) })
  const inPhase = page.phaseLessons.findIndex((l) => l.id === lesson.id)
  const watermark = [page.viewer.name, page.viewer.studentId].filter(Boolean).join(' · ')
  // Learners who can watch mark lessons as complete (D94); staff and mentors preview without progress.
  const done = new Set(page.doneIds ?? [])
  const canMark = page.role === 'learner' && page.access === 'watch'
  const links = {
    instalments: enrolment ? instalmentsPath(enrolment.reference) : null,
    logIn: `/login?next=${encodeURIComponent(lessonPath(lesson.id))}`,
  }
  // Doubts (D96): learners ask while they can watch or are paused; staff and mentors answer in /teach.
  const doubtsMode =
    page.role !== 'learner' ? 'preview' : mayAskDoubt(page.access) ? 'ask' : 'closed'
  const mentorFirst = side?.mentor?.name.trim().split(/\s+/)[0] ?? null
  // = lessonTabHref('doubts'), which LessonTabs opens (a client module's function can't run here).
  const askHref = doubtsMode === 'ask' ? '#lesson-doubts' : null
  const roadmapHref = enrolment
    ? `/dashboard?enrolment=${encodeURIComponent(enrolment.reference)}#roadmap`
    : null

  const crumbs = [
    roadmapHref
      ? { label: tl('nav.roadmap'), href: roadmapHref }
      : {
          label: course.shortName || course.title,
          href: course.slug ? programmeHref(course.slug) : undefined,
        },
    ...(roadmapHref ? [{ label: course.title }] : []),
    {
      label: phase ? t('phaseCrumb', { number: phase.position, title: phase.title }) : course.title,
    },
  ]
  const facts = [
    inPhase >= 0 && t('of', { position: inPhase + 1, count: page.phaseLessons.length }),
    t('video', { length: length(lesson.durationSeconds) }),
    side?.mentor && t('mentorBy', { name: side.mentor.name }),
  ].filter((f): f is string => !!f)

  return (
    <>
      <LearnerHeader
        crumbs={crumbs}
        title={lesson.title}
        meta={
          <p className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-sm text-ink-soft">
            {facts.map((fact, i) => (
              <span key={i} className="flex gap-3.5">
                {fact}
                {i < facts.length - 1 && <span aria-hidden>·</span>}
              </span>
            ))}
          </p>
        }
        bellHref={enrolment ? '/dashboard#announcements' : null}
        chipLook="light"
      />

      <LessonPlayerProvider
        initial={playback}
        playbackPath={page.playbackPath}
        chapters={lesson.chapters}
        durationSeconds={lesson.durationSeconds}
      >
        <div
          className="stagger grid items-start gap-5 min-[1180px]:grid-cols-[minmax(0,1fr)_21.25rem]"
          style={{ '--i': 1 } as CSSProperties}
        >
          <div className="flex min-w-0 flex-col gap-4">
            {playback ? (
              <LessonPlayer watermark={watermark} problemLinks={links} />
            ) : (
              <PlayerNotice
                state={page.access === 'watch' ? 'unavailable' : page.access}
                action={
                  page.access === 'paused' && enrolment
                    ? {
                        href: instalmentsPath(enrolment.reference),
                        label: t('notice.paused.action'),
                      }
                    : page.access === 'expired'
                      ? {
                          href: `${HELP_PATH}/new${enrolment ? `?enrollment=${enrolment.id}` : ''}`,
                          label: t('notice.expired.action'),
                        }
                      : null
                }
              />
            )}

            {(page.previous || page.next || canMark) && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                {(page.previous || page.next) && (
                  <nav aria-label={t('navLabel')} className="flex flex-wrap gap-2">
                    {page.previous && (
                      <Link href={page.previous.href} rel="prev" className={ROW_LINK}>
                        <ArrowLeft aria-hidden className="size-4 shrink-0" strokeWidth={2.5} />
                        <span>
                          {t.rich('previous', {
                            title: page.previous.title,
                            sr: (chunks) => <span className="sr-only">{chunks}</span>,
                          })}
                        </span>
                      </Link>
                    )}
                    {page.next && (
                      <Link href={page.next.href} rel="next" className={ROW_LINK}>
                        <span>{t('next', { title: page.next.title })}</span>
                        <ArrowRight aria-hidden className="size-4 shrink-0" strokeWidth={2.5} />
                      </Link>
                    )}
                  </nav>
                )}
                {canMark && <LessonDoneButton lessonId={lesson.id} done={done.has(lesson.id)} />}
              </div>
            )}

            {/* Lesson tabs (M30): "Ask … a doubt" elsewhere on the page links to #lesson-doubts. */}
            <section
              aria-label={t('tabs.label')}
              className={cn(CARD_CLASS, '@container gap-5 leading-normal')}
            >
              <LessonTabs
                label={t('tabs.label')}
                tabs={[
                  {
                    key: 'overview',
                    label: t('tabs.overview'),
                    panel: (
                      <div className="grid gap-6 @2xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
                        <div className="flex min-w-0 flex-col gap-[1.375rem]">
                          <div className="flex flex-col gap-2.5">
                            <h2 id="lesson-about" className="font-display text-2xl font-bold">
                              {t('about')}
                            </h2>
                            <p className="leading-[1.65] text-ink-soft">{lesson.summary}</p>
                          </div>
                          {lesson.outcomes.length > 0 && (
                            <div className="flex flex-col gap-2.5">
                              <h3 className="font-display text-[1.1875rem] font-bold">
                                {t('outcomes')}
                              </h3>
                              <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11.875rem),1fr))] gap-2">
                                {lesson.outcomes.map((o, i) => (
                                  <li
                                    key={i}
                                    className="flex items-start gap-2.5 rounded-[0.875rem] bg-paper p-3 text-sm leading-[1.45]"
                                  >
                                    <span
                                      aria-hidden
                                      className="flex size-[1.375rem] shrink-0 items-center justify-center rounded-full bg-yellow text-black"
                                    >
                                      <Check className="size-3" strokeWidth={3.2} />
                                    </span>
                                    {o}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                          <ChapterList title={t('chapters')} />
                        </div>
                        {side && (side.mentor || side.nextClass) && (
                          <div className="flex flex-col gap-3.5">
                            {side.mentor && <MentorCard side={side} askHref={askHref} />}
                            {side.nextClass && enrolment && (
                              <NextClassCard
                                side={side}
                                when={t('nextClass.when', {
                                  day: format.date(
                                    todayIn(zone, new Date(side.nextClass.startsAt)),
                                    'weekdayDayMonth',
                                  ),
                                  time: format.classTime(
                                    new Date(side.nextClass.startsAt),
                                    new Date(side.nextClass.endsAt),
                                    zone,
                                  ),
                                })}
                                scheduleHref={`/dashboard/${enrolment.reference}#schedule`}
                              />
                            )}
                          </div>
                        )}
                      </div>
                    ),
                  },
                  {
                    key: 'notes',
                    label: t('tabs.notes'),
                    count: materials.notes.pages,
                    countLabel: t('tabs.notesCount', { count: materials.notes.pages }),
                    focusablePanel: !(materials.notes.pages && page.access === 'watch'),
                    panel: (
                      <NotesPanel notes={materials.notes} access={page.access} links={links} />
                    ),
                  },
                  {
                    key: 'resources',
                    label: t('tabs.resources'),
                    count: materials.resources.length,
                    countLabel: t('tabs.resourcesCount', { count: materials.resources.length }),
                    panel: <ResourcesPanel resources={materials.resources} />,
                  },
                  {
                    key: 'assignment',
                    label: t('tabs.assignment'),
                    panel: (
                      <AssignmentPanel
                        assignment={materials.assignment}
                        mentor={side?.mentor?.name ?? null}
                        format={format}
                        zone={zone}
                      />
                    ),
                  },
                  {
                    key: 'doubts',
                    label: t('tabs.doubts'),
                    count: doubts.length,
                    countLabel: t('tabs.doubtsCount', { count: doubts.length }),
                    panel: (
                      <DoubtsPanel
                        lessonId={lesson.id}
                        mentor={mentorFirst}
                        mode={doubtsMode}
                        viewer={user.name}
                        items={doubts.map((d) => ({
                          ...d,
                          when: format.ago(new Date(d.askedAt), now, zone),
                        }))}
                      />
                    ),
                  },
                ]}
              />
            </section>
          </div>

          <aside aria-label={t('phase.aside')} className="flex min-w-0 flex-col gap-4">
            <PhaseLessons
              page={page}
              current={lesson.id}
              done={page.doneIds ? done : null}
              lengthOf={(l) => length(l.durationSeconds)}
            />
            {phase?.project && (
              <section
                aria-labelledby="lesson-project"
                data-tone={course.tone ?? undefined}
                className="on-black tone-glow flex flex-col gap-2.5 rounded-xl border border-transparent bg-paper p-[1.375rem] [--glow-size:60%_80%] dark:border-rule"
              >
                <p className="annot text-tone-deep">
                  {t('project.label', { position: phase.position })}
                </p>
                <h2
                  id="lesson-project"
                  className="font-display text-[1.3125rem] leading-[1.15] font-bold"
                >
                  {phase.project}
                </h2>
                <p className="text-sm leading-[1.55] text-ink-soft">{t('project.body')}</p>
              </section>
            )}
            {page.role === 'learner' && (
              <section
                aria-labelledby="lesson-help"
                className={cn(CARD_CLASS, 'gap-2.5 leading-normal')}
              >
                <h2 id="lesson-help" className="font-display text-[1.1875rem] font-bold">
                  {t('help.title')}
                </h2>
                <p className="text-sm leading-[1.55] text-ink-soft">{t('help.body')}</p>
                <div className="flex flex-wrap gap-2">
                  {askHref && (
                    <Button asChild variant="accent" className="h-[2.625rem] px-4 text-sm">
                      <a href={askHref}>{t('help.ask')}</a>
                    </Button>
                  )}
                  <Button asChild variant="outline" className="h-[2.625rem] px-4 text-sm">
                    <Link
                      href={`${HELP_PATH}/new${enrolment ? `?enrollment=${enrolment.id}` : ''}`}
                    >
                      {t('help.action')}
                    </Link>
                  </Button>
                </div>
              </section>
            )}
          </aside>
        </div>
      </LessonPlayerProvider>
    </>
  )
}

/** In place of the player: recordings paused (overdue instalment), closed, or the video not ready. */
async function PlayerNotice({
  state,
  action,
}: {
  state: 'paused' | 'expired' | 'unavailable'
  action: { href: string; label: string } | null
}) {
  const t = await getTranslations('lesson.notice')
  return (
    <section
      aria-labelledby="lesson-notice"
      className="on-black flex aspect-video flex-col items-start justify-end gap-3 rounded-xl border border-transparent bg-paper p-[clamp(1.25rem,4vw,2.5rem)] max-sm:aspect-auto max-sm:min-h-64 dark:border-rule"
    >
      <h2 id="lesson-notice" className="font-display text-title leading-[1.1] font-bold">
        {t(`${state}.title`)}
      </h2>
      <p className="max-w-xl text-ink-soft">{t(`${state}.body`)}</p>
      {action && (
        <Button asChild size="lg" variant={state === 'paused' ? 'accent' : 'default'}>
          <Link href={action.href}>{action.label}</Link>
        </Button>
      )}
    </section>
  )
}

/** "your mentor": the batch's first published mentor (board card on paper), with "Ask … a doubt". */
async function MentorCard({
  side,
  askHref,
}: {
  side: LessonBatchContext
  /** Opens the doubts tab; null when the viewer can't ask. */
  askHref: string | null
}) {
  const t = await getTranslations('lesson.mentor')
  const mentor = side.mentor!
  return (
    <div className="flex flex-col gap-3.5 rounded-[1.25rem] border border-rule bg-paper p-5">
      <p className="annot text-ink-soft">{t('label')}</p>
      <div className="flex items-center gap-3.5">
        <span className="relative flex size-[3.75rem] shrink-0 items-center justify-center overflow-hidden rounded-full bg-paper-sunken font-display font-bold">
          {mentor.photo ? (
            <Image src={mentor.photo.url} alt="" fill sizes="60px" className="object-cover" />
          ) : (
            <span aria-hidden>{initials(mentor.name)}</span>
          )}
        </span>
        <span className="flex min-w-0 flex-col gap-0.5 leading-tight">
          <span className="text-[1.0625rem] font-bold">{mentor.name}</span>
          {mentor.headline && (
            <span className="text-sm text-ink-soft">
              {t('role', { headline: mentor.headline, years: mentor.experienceYears ?? 0 })}
            </span>
          )}
        </span>
      </div>
      <p className="text-sm leading-[1.55] text-ink-soft">
        {t('line', { type: side.batchType ?? 'other' })}
      </p>
      {askHref && (
        <Button asChild className="h-11 self-start px-[1.125rem] text-sm">
          <a href={askHref}>
            {t('ask', { name: mentor.name.trim().split(/\s+/)[0] ?? mentor.name })}
          </a>
        </Button>
      )}
    </div>
  )
}

/** The batch's next live class (black card): when, its topic and a link to the schedule. */
async function NextClassCard({
  side,
  when,
  scheduleHref,
}: {
  side: LessonBatchContext
  when: string
  scheduleHref: string
}) {
  const t = await getTranslations('lesson.nextClass')
  const next = side.nextClass!
  return (
    <div className="on-black flex flex-col gap-2.5 rounded-[1.25rem] border border-transparent bg-paper p-5 dark:border-rule">
      <p className="annot text-yellow">{t('label', { type: side.batchType ?? 'other' })}</p>
      <p className="font-display text-[1.3125rem] leading-[1.15] font-bold">{when}</p>
      {next.topic && <p className="text-sm leading-[1.55] text-ink-soft">{next.topic}</p>}
      <Link
        href={scheduleHref}
        className="inline-flex items-center gap-1 self-start text-sm font-bold text-yellow underline underline-offset-4"
      >
        {t('schedule')}
        <ArrowRight aria-hidden className="size-3.5" strokeWidth={2.5} />
      </Link>
    </div>
  )
}

/** The phase's lessons (board's right card): the one playing marked, the others linked in order. */
async function PhaseLessons({
  page,
  current,
  done,
  lengthOf,
}: {
  page: LessonPage
  current: number
  /** The learner's completed lessons; null for staff and mentors (no progress). */
  done: ReadonlySet<number> | null
  lengthOf: (lesson: LessonLink) => string
}): Promise<ReactNode> {
  const t = await getTranslations('lesson.phase')
  const { phase } = page
  if (!phase || !page.phaseLessons.length) return null
  const progress = done
    ? lessonProgress(
        page.phaseLessons.map((l) => l.id),
        done,
      )
    : null
  return (
    <section aria-labelledby="lesson-phase" className={cn(CARD_CLASS, 'gap-3.5 leading-normal')}>
      <p className="annot text-ink-soft">
        {t('label', { position: phase.position, of: phase.of })}
      </p>
      <h2 id="lesson-phase" className="font-display text-2xl leading-[1.1] font-bold">
        {phase.title}
      </h2>
      {progress && (
        <div className="flex flex-col gap-1.5">
          <span
            role="progressbar"
            aria-label={t('progressLabel')}
            aria-valuemin={0}
            aria-valuemax={progress.total}
            aria-valuenow={progress.done}
            aria-valuetext={t('progress', progress)}
            className="h-2 overflow-hidden rounded-full bg-paper-sunken dark:bg-rule"
          >
            <span
              className="block h-full rounded-full bg-yellow"
              style={{ width: `${progress.percent}%` }}
            />
          </span>
          <span className="text-[0.8125rem] text-ink-soft">{t('progress', progress)}</span>
        </div>
      )}
      <ol aria-label={t('list', { title: phase.title })} className="flex flex-col gap-1">
        {page.phaseLessons.map((l, i) => {
          const here = l.id === current
          const finished = !!done?.has(l.id)
          return (
            <li key={l.id}>
              <Link
                href={l.href}
                aria-current={here ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-[0.875rem] border p-2.5 transition-colors duration-150',
                  here ? 'border-yellow bg-saffron-wash' : 'border-transparent hover:border-rule',
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'flex size-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-extrabold tabular-nums',
                    finished
                      ? 'border-ink bg-ink text-paper-raised'
                      : here
                        ? 'border-yellow bg-yellow text-black'
                        : 'border-rule bg-paper-raised text-ink-soft',
                  )}
                >
                  {finished ? (
                    <Check className="size-[0.8125rem]" strokeWidth={3.4} />
                  ) : here ? (
                    <Play className="size-3 translate-x-px fill-current" strokeWidth={0} />
                  ) : (
                    i + 1
                  )}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-sm leading-[1.35] font-semibold">{l.title}</span>
                  <span className="text-xs text-ink-soft">
                    {here
                      ? t(finished ? 'completedHere' : 'nowPlaying', { length: lengthOf(l) })
                      : lengthOf(l)}
                  </span>
                </span>
                {progress && (!here || finished) && (
                  <span className="sr-only">{t(finished ? 'status.done' : 'status.todo')}</span>
                )}
              </Link>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
