/*
 * The enrol flow (M25, D78): its four steps and the rules that decide what
 * each step shows. Pure functions; the pages and the browser use the same ones.
 */
import {
  type PlanBatch,
  type PlanSelection,
  type ProgrammePlan,
  resolvePlan,
} from '../catalog/plan'
import { BATCH_TYPES, type Level, type PlanParams } from '../catalog/programmes'
import type { CheckoutState } from '../payments/service'

/** The steps, in order (board: Plan → Details → Payment → Done). */
export const ENROL_STEPS = ['plan', 'details', 'payment', 'done'] as const
export type EnrolStep = (typeof ENROL_STEPS)[number]

/** Only open batches can be enrolled in; upcoming and full ones are listed but never picked. */
export function isEnrollable(batch: Pick<PlanBatch, 'status'>): boolean {
  return batch.status === 'open'
}

/** The batches step 1 lists for a level: Weekday, Weekend, Fast-track, then the soonest first. */
export function levelBatches(batches: readonly PlanBatch[], level: Level | null): PlanBatch[] {
  return batches
    .filter((b) => b.level === level)
    .sort(
      (a, b) =>
        BATCH_TYPES.indexOf(a.type) - BATCH_TYPES.indexOf(b.type) ||
        a.startDate.localeCompare(b.startDate) ||
        a.code.localeCompare(b.code),
    )
}

/**
 * Step 1's plan: M22's resolvePlan over the open batches only. A requested
 * batch that can't be picked (full, not open yet) keeps its level and batch
 * type, so the soonest open batch of that kind is shown instead.
 */
export function resolveEnrolPlan(
  plan: Pick<ProgrammePlan, 'levels' | 'batches'>,
  request: PlanParams,
): PlanSelection {
  const named = request.batch
    ? plan.batches.find((b) => b.code.toLowerCase() === request.batch)
    : undefined
  return resolvePlan(
    { levels: plan.levels, batches: plan.batches.filter(isEnrollable) },
    {
      level: request.level ?? named?.level ?? null,
      type: request.type ?? named?.type ?? null,
      batch: request.batch,
    },
  )
}

/** The step the enrolment page shows for a checkout state; null once the flow is over (no step list). */
export function enrolStepOf(state: CheckoutState): EnrolStep | null {
  switch (state) {
    case 'confirmed':
    case 'processing':
    case 'awaiting_offline':
      return 'done'
    case 'awaiting_payment':
    case 'failed':
    case 'expired':
      return 'payment'
    default:
      return null // refund_requested, seat_lost, withdrawn, closed
  }
}
