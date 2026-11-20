import config from '@payload-config'
import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'
import { type CSSProperties, cache } from 'react'

import { AnnouncementsCard } from '@/components/dashboard/announcements-card'
import { BOARD_GRID_CLASS } from '@/components/dashboard/card'
import { EnrolmentCard } from '@/components/dashboard/enrolment-card'
import { CourseFeeCard } from '@/components/dashboard/course-fee-card'
import { InstalmentsCard } from '@/components/dashboard/instalments-card'
import { EnrolledBand } from '@/components/dashboard/programme-band'
import { ResourcesCard } from '@/components/dashboard/resources-card'
import { RoadmapCard } from '@/components/dashboard/roadmap-card'
import { SessionsCard } from '@/components/dashboard/sessions-card'
import { LearnerHeader } from '@/components/learner/learner-header'
import { PracticeSection } from '@/components/site/practice-section'
import { createFormat } from '@/i18n/format'
import { notFoundMetadata } from '@/i18n/metadata'
import { DEFAULT_TIMEZONE } from '@/lib/time'
import { cn } from '@/lib/utils'
import { getCurrentUser, requireUser } from '@/modules/accounts/current-user'
import { courseTone } from '@/modules/catalog/programmes'
import { listProgrammes, listSubjects } from '@/modules/catalog/queries'
import { instituteToday } from '@/modules/enrollment/rules'
import { getEnrolmentBoard } from '@/modules/learning/board'
import { listLessons } from '@/modules/learning/lessons'
import { courseFeeFor } from '@/modules/payments/fee-later'
import { instalmentPlansFor } from '@/modules/payments/instalments'
import { checkoutStatusPath } from '@/modules/payments/service'

type Props = PageProps<'/dashboard/[reference]'>

/** The signed-in learner's board for one enrolment, once per request (metadata + page). */
const loadBoard = cache(async (reference: string) => {
  const user = await getCurrentUser()
  return user ? getEnrolmentBoard(await getPayload({ config }), user, reference) : null
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { reference } = await params
  const result = await loadBoard(reference)
  if (!result) return notFoundMetadata()
  const t = await getTranslations('meta')
  return {
    title:
      result.kind === 'board'
        ? t('batchSpace', { programme: result.board.course.shortName })
        : t('dashboard'),
    robots: { index: false },
  }
}

/** One enrolment from the learner's side (D83): the band, roadmap and facts, then every class, unit, resource and announcement. */
export default async function EnrolmentPage({ params }: Props) {
  const { reference } = await params
  const user = await requireUser(`/dashboard/${reference}`)
  const result = await loadBoard(reference)
  if (!result) notFound()
  if (result.kind === 'not_in_class') redirect(checkoutStatusPath(reference))
  const { board } = result
  const now = new Date()
  const payload = await getPayload({ config })
  const [t, locale, programmes, subjects, plans, lessons, fee] = await Promise.all([
    getTranslations('dashboard'),
    getLocale(),
    listProgrammes(),
    listSubjects(),
    instalmentPlansFor(payload, user, [board.enrolment.id]),
    listLessons(payload, user, board.course.id),
    courseFeeFor(payload, user, board.enrolment.id, now),
  ])
  const plan = plans.get(board.enrolment.id) ?? null
  const format = createFormat(locale)
  const tone = courseTone(board.course, programmes, subjects)
  const zone = user.timezone || board.batch.timezone || DEFAULT_TIMEZONE

  return (
    <>
      <LearnerHeader
        crumbs={[{ href: '/dashboard', label: t('title') }, { label: board.course.shortName }]}
        bellHref="#announcements"
      />
      <EnrolledBand board={board} tone={tone} format={format} zone={zone} as="h1" onSpace />
      <div className={cn(BOARD_GRID_CLASS, 'stagger')} style={{ '--i': 1 } as CSSProperties}>
        <RoadmapCard roadmap={board.roadmap} zone={zone} format={format} lessons={lessons} />
        <EnrolmentCard board={board} plan={plan} format={format} />
      </div>
      <div className="stagger flex flex-col gap-5" style={{ '--i': 2 } as CSSProperties}>
        {fee && <CourseFeeCard fee={fee} reference={reference} format={format} />}
        {plan && (
          <InstalmentsCard
            plan={plan}
            programme={board.course.shortName}
            format={format}
            today={instituteToday(now)}
            zone={zone}
          />
        )}
        <SessionsCard board={board} variant="space" format={format} />
        <PracticeSection
          reference={reference}
          practice={board.practice}
          timezone={zone}
          format={format}
          tone={tone}
        />
        <ResourcesCard board={board} variant="space" />
        <AnnouncementsCard
          variant="space"
          announcements={board.announcements}
          reference={reference}
          zone={zone}
          now={now}
          format={format}
        />
      </div>
    </>
  )
}
