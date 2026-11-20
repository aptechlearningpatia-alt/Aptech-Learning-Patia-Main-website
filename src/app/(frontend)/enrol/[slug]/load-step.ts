import 'server-only'

import { notFound, redirect } from 'next/navigation'

import type { EnrolSummaryProps } from '@/components/enrol/summary'
import {
  batchPath,
  courseBatchesHref,
  enrolPath,
  enrolPlanHref,
  type EnrolFormStep,
  enrolStepPath,
  isProgramme,
  parsePlanParams,
} from '@/modules/catalog/programmes'
import { getCourseBySlug, getEnrolBatch, listProgrammes } from '@/modules/catalog/queries'
import type { SubjectTone } from '@/modules/catalog/tones'
import type { EnrolBatch } from '@/modules/catalog/views'
import type { Course } from '@/payload-types'

/** What steps 2 and 3 show, or a redirect/404 when the address doesn't name a joinable plan. */
export type EnrolStepData = {
  course: Course
  /** "programme" (has phases) or "course" (older single-level course). */
  kind: 'programme' | 'course'
  tone: SubjectTone | null
  batch: EnrolBatch
  /** This step's canonical address (the sign-in `next`). */
  path: string
  /** Where "Back" goes. */
  backHref: string
}

/**
 * Steps 2–3 (M25): the course from the slug, the batch from ?batch= (read as a
 * visitor, live seats). A missing or unknown batch goes back to step 1 (older
 * courses: their batch list); a ?level= that isn't the batch's (a plan changed
 * without JavaScript) goes back to step 1 at that level.
 */
export async function loadEnrolStep(
  slug: string,
  query: Record<string, string | string[] | undefined>,
  step: EnrolFormStep,
): Promise<EnrolStepData> {
  const course = await getCourseBySlug(slug)
  if (!course) notFound()
  const programme = isProgramme(course)
  const request = parsePlanParams(query)
  const restart = programme
    ? enrolPlanHref(slug, { level: request.level })
    : courseBatchesHref(course)
  if (!request.batch) redirect(restart)
  const batch = await getEnrolBatch(course, request.batch)
  if (!batch) redirect(restart)
  if (programme && request.level && batch.level !== request.level)
    redirect(enrolPlanHref(slug, { level: request.level }))
  const tone = programme
    ? ((await listProgrammes()).find((p) => p.id === course.id)?.tone ?? null)
    : null
  return {
    course,
    kind: programme ? 'programme' : 'course',
    tone,
    batch,
    path: enrolStepPath(slug, batch.code, step),
    backHref:
      step === 'details'
        ? programme
          ? enrolPath(slug, batch.code)
          : batchPath(slug, batch.code)
        : enrolStepPath(slug, batch.code, 'details'),
  }
}

/** The summary card's rows for steps 2–3 (the money rows are added by the step). */
export function summaryOf(step: EnrolStepData): Omit<EnrolSummaryProps, 'money'> {
  return {
    title: step.course.title,
    tone: step.tone,
    kind: step.kind,
    level: step.batch.level ?? step.course.level,
    weeks: step.batch.weeks,
    batch: step.batch,
  }
}

/** Why a batch can't be joined on steps 2–3 (its visitor status), or null when it is open. */
export function unavailableReason(
  status: EnrolBatch['status'],
): 'upcoming' | 'full' | 'closed' | 'cancelled' | null {
  if (status === 'open') return null
  return status
}
