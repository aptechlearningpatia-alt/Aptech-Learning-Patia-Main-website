import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'

import { PlanStep } from '@/components/enrol/plan-step'
import { EnrolLayout } from '@/components/enrol/shell'
import { notFoundMetadata } from '@/i18n/metadata'
import { selectionParams } from '@/modules/catalog/plan'
import {
  courseBatchesHref,
  enrolStepPath,
  isProgramme,
  parsePlanParams,
} from '@/modules/catalog/programmes'
import { getCourseBySlug, getProgrammePlan, listProgrammes } from '@/modules/catalog/queries'
import { resolveEnrolPlan } from '@/modules/enrollment/flow'

type Props = PageProps<'/enrol/[slug]'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const course = await getCourseBySlug(slug)
  if (!course) return notFoundMetadata()
  const t = await getTranslations('meta')
  return { title: t('enrolPlan', { course: course.title }), robots: { index: false } }
}

/**
 * Step 1 of enrolling (M25): choose the programme, level and batch, with the
 * fee beside it. Open to everyone. Older single-level courses have nothing to
 * choose and start at the details step of their batch.
 */
export default async function EnrolPlanPage({ params, searchParams }: Props) {
  const { slug } = await params
  const course = await getCourseBySlug(slug)
  if (!course) notFound()
  const request = parsePlanParams(await searchParams)
  if (!isProgramme(course))
    redirect(
      request.batch ? enrolStepPath(slug, request.batch, 'details') : courseBatchesHref(course),
    )

  const [plan, programmes] = await Promise.all([getProgrammePlan(course), listProgrammes()])
  const me = programmes.find((p) => p.id === course.id)
  if (!me) notFound()
  const selection = resolveEnrolPlan(plan, request)
  const notice =
    request.batch && selection.batch?.code.toLowerCase() !== request.batch
      ? selection.batch
        ? 'moved'
        : 'unavailable'
      : null

  return (
    <EnrolLayout step="plan">
      <PlanStep
        programme={{ slug: me.slug, title: me.title, tone: me.tone }}
        programmes={programmes.map((p) => ({ slug: p.slug, title: p.title, tone: p.tone }))}
        plan={plan}
        initial={selectionParams(selection)}
        notice={notice}
      />
    </EnrolLayout>
  )
}
