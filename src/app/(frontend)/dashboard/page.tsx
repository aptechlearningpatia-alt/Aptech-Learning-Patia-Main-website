import config from '@payload-config'
import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'
import type { CSSProperties } from 'react'

import { AnnouncementsCard } from '@/components/dashboard/announcements-card'
import { BoardSwitcher } from '@/components/dashboard/board-switcher'
import { BOARD_GRID_CLASS } from '@/components/dashboard/card'
import { CareerPrepCard } from '@/components/dashboard/career-prep-card'
import { InstalmentNotice, InstalmentsCard } from '@/components/dashboard/instalments-card'
import { PastEnrolments, PaymentsCard } from '@/components/dashboard/payments-card'
import { PendingEnrolments } from '@/components/dashboard/pending-enrolments'
import { EmptyBand, EnrolledBand, PendingBand } from '@/components/dashboard/programme-band'
import { ProjectsCard } from '@/components/dashboard/projects-card'
import { ResourcesCard } from '@/components/dashboard/resources-card'
import { RoadmapCard } from '@/components/dashboard/roadmap-card'
import { SessionsCard } from '@/components/dashboard/sessions-card'
import { FormAlert } from '@/components/forms/fields'
import { CommunityLink } from '@/components/learner/community-link'
import { LearnerHeader } from '@/components/learner/learner-header'
import { createFormat } from '@/i18n/format'
import { dayPeriod, DEFAULT_TIMEZONE, hourIn } from '@/lib/time'
import { cn } from '@/lib/utils'
import { requireUser } from '@/modules/accounts/current-user'
import { firstName } from '@/modules/accounts/welcome'
import { courseTone } from '@/modules/catalog/programmes'
import { getSiteSettings, listProgrammes, listSubjects } from '@/modules/catalog/queries'
import { getLearnerBoard } from '@/modules/learning/board'
import { careerPrepFor } from '@/modules/learning/career-prep'
import { listLessons } from '@/modules/learning/lessons'
import { instituteToday } from '@/modules/enrollment/rules'
import { learnerStreak } from '@/modules/learning/practice'
import { JOIN_OPENS_MINUTES } from '@/modules/learning/rules'
import { instalmentPlansFor } from '@/modules/payments/instalments'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('dashboard'), robots: { index: false } }
}

const JOIN_NOTICES = ['not_yet', 'over', 'cancelled', 'no_link'] as const

/** "My learning" (D83): the learner's board — one enrolment's programme, roadmap, classes, practice and news. */
export default async function DashboardPage({ searchParams }: PageProps<'/dashboard'>) {
  const user = await requireUser('/dashboard')
  const payload = await getPayload({ config })
  const params = await searchParams
  const now = new Date()
  const [learner, settings, programmes, subjects, locale, t] = await Promise.all([
    getLearnerBoard(payload, user, {
      reference: typeof params.enrolment === 'string' ? params.enrolment : null,
      now,
    }),
    getSiteSettings(),
    listProgrammes(),
    listSubjects(),
    getLocale(),
    getTranslations('dashboard'),
  ])
  const { board } = learner
  const zone = user.timezone || board?.batch.timezone || DEFAULT_TIMEZONE
  // Second round (needs the board): the streak, the learner's own career preparation (C1) and
  // the instalment plans of the board's and the paid enrolments (M26).
  const planIds = new Set(learner.payments.map((p) => p.enrollmentId))
  if (board) planIds.add(board.enrolment.id)
  const [streak, prep, plans, lessons] = await Promise.all([
    board ? learnerStreak(payload, user, now, board.batch.timezone) : null,
    board ? careerPrepFor(payload, user) : null,
    instalmentPlansFor(payload, user, [...planIds]),
    // The board's recorded lessons (M29), linked from their roadmap phase.
    board ? listLessons(payload, user, board.course.id) : [],
  ])
  const plan = board ? (plans.get(board.enrolment.id) ?? null) : null
  const today = instituteToday(now)
  const parts = new Map(
    [...plans.values()].flatMap((p) =>
      p.instalments.map((part) => [part.id, { number: part.number, of: part.of }] as const),
    ),
  )
  const format = createFormat(locale)
  const joinNotice = JOIN_NOTICES.find((n) => n === params.join)
  const tone = board ? courseTone(board.course, programmes, subjects) : undefined
  const switcherTones = new Map(
    learner.boards.map((b) => [
      b.reference,
      courseTone({ id: b.courseId, tone: b.tone, subject: b.subject }, programmes, subjects),
    ]),
  )

  return (
    <>
      <LearnerHeader
        eyebrow={t(`greeting.${dayPeriod(hourIn(zone, now))}`)}
        title={t('welcome', {
          returning: learner.returning ? 'yes' : 'no',
          name: firstName(user.name) || user.name,
        })}
        bellHref={board ? '#announcements' : null}
      />
      {joinNotice && (
        <FormAlert message={t(`join.${joinNotice}`, { minutes: JOIN_OPENS_MINUTES })} />
      )}
      {plan && <InstalmentNotice plan={plan} format={format} today={today} />}
      {board && learner.pending.length > 0 && <PendingEnrolments pending={learner.pending} />}
      {board && learner.boards.length > 1 && (
        <BoardSwitcher
          boards={learner.boards}
          current={board.enrolment.reference}
          tones={switcherTones}
        />
      )}

      {board ? (
        <EnrolledBand board={board} tone={tone} format={format} zone={zone} as="h2" />
      ) : learner.pending[0] ? (
        <>
          <PendingBand pending={learner.pending[0]} />
          {learner.pending.length > 1 && <PendingEnrolments pending={learner.pending.slice(1)} />}
        </>
      ) : (
        <EmptyBand />
      )}

      {board && (
        <div className={cn(BOARD_GRID_CLASS, 'stagger')} style={{ '--i': 1 } as CSSProperties}>
          {board && (
            <>
              <RoadmapCard roadmap={board.roadmap} zone={zone} format={format} lessons={lessons} />
              <SessionsCard board={board} variant="board" format={format} />
              <ProjectsCard board={board} streak={streak} zone={zone} format={format} />
              {prep && (
                <CareerPrepCard
                  items={prep}
                  enrollmentId={board.enrolment.id}
                  timezone={zone}
                  format={format}
                />
              )}
              <ResourcesCard board={board} variant="board" />
            </>
          )}
          <AnnouncementsCard
            variant="board"
            announcements={board?.announcements ?? []}
            reference={board?.enrolment.reference ?? null}
            zone={zone}
            now={now}
            format={format}
          />
        </div>
      )}

      {settings.whatsappCommunityUrl && (
        <CommunityLink
          variant="banner"
          className="lg:hidden"
          url={settings.whatsappCommunityUrl}
          instituteName={settings.instituteName}
        />
      )}

      {(plan || learner.payments.length > 0 || learner.past.length > 0) && (
        <div className="stagger flex flex-col gap-5" style={{ '--i': 2 } as CSSProperties}>
          {plan && board && (
            <InstalmentsCard
              plan={plan}
              programme={board.course.shortName}
              format={format}
              today={today}
              zone={zone}
            />
          )}
          {learner.payments.length > 0 && (
            <PaymentsCard payments={learner.payments} parts={parts} format={format} />
          )}
          {learner.past.length > 0 && <PastEnrolments past={learner.past} />}
        </div>
      )}
    </>
  )
}
