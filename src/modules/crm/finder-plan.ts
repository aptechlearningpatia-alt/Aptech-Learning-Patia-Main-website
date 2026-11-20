import { sql } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

import { txDb, withTransaction } from '@/lib/db'
import { env } from '@/lib/env'
import { signValue, verifyValue } from '@/lib/signed-token'
import { FINDER_PATH, type FinderAnswers } from '@/modules/catalog/finder'
import type { BatchType, Level } from '@/modules/catalog/programmes'
import type { Inquiry } from '@/payload-types'

import { queueEmail } from '../notifications/queue'
import { canCorrectFinderPlan, FINDER_PLAN_TYPE, PLAN_CORRECTION_MINUTES } from './rules'

const CHANGE_PURPOSE = 'finder-plan-change'

/** A programme-finder plan a visitor asked for on WhatsApp (M23). */
export type NewFinderPlan = {
  answers: FinderAnswers
  /** What the finder suggested, worked out again on the server. */
  plan: { courseId: number; level: Level; type: BatchType; batchId: number | null }
  name: string
  /** E.164, e.g. "+919876543210". */
  phone: string
  email?: string
  timezone?: string
  consentText: string
  ipHash: string
  /** The plan being corrected (from a valid change token): updated in place while that is still allowed. */
  correctionOf?: number
}

/**
 * Save a finder plan as a "Programme finder plan" inquiry and queue, in the
 * same transaction, the staff alert and — when they gave an email — the
 * visitor's copy. A correction updates the plan instead (once, within 30
 * minutes, while it is still New: canCorrectFinderPlan); otherwise a new plan
 * is saved. Nothing is sent on WhatsApp automatically: staff send it (R3).
 */
export async function saveFinderPlan(
  payload: Payload,
  input: NewFinderPlan,
  now = new Date(),
): Promise<{ inquiry: Inquiry; jobIds: (number | string)[]; corrected: boolean }> {
  return withTransaction(payload, async (req) => {
    const fields = {
      name: input.name,
      phone: input.phone,
      email: input.email ?? null,
      course: input.plan.courseId,
      batch: input.plan.batchId,
      timezone: input.timezone,
      consentAt: now.toISOString(),
      consentText: input.consentText,
    }
    const finder = { ...input.answers, level: input.plan.level, batchType: input.plan.type }
    const queue = async (id: number) => [
      ...(input.email ? [await queueEmail(req, 'inquiry.received', id)] : []),
      await queueEmail(req, 'inquiry.staffAlert', id),
    ]
    if (input.correctionOf !== undefined) {
      // Lock the row so two corrections at once can't both pass the check.
      await (
        await txDb(req)
      ).execute(sql`select id from inquiries where id = ${input.correctionOf} for update`)
      const existing = await payload.findByID({
        collection: 'inquiries',
        id: input.correctionOf,
        depth: 0,
        overrideAccess: true,
        req,
        disableErrors: true,
      })
      if (existing && canCorrectFinderPlan(existing, now)) {
        const inquiry = await payload.update({
          collection: 'inquiries',
          id: existing.id,
          data: { ...fields, finder: { ...finder, correctedAt: now.toISOString() } },
          overrideAccess: true,
          req,
        })
        return { inquiry, jobIds: await queue(inquiry.id), corrected: true }
      }
    }
    const inquiry = await payload.create({
      collection: 'inquiries',
      data: {
        type: FINDER_PLAN_TYPE,
        ...fields,
        finder,
        sourcePage: FINDER_PATH,
        ipHash: input.ipHash,
        stage: 'new',
      },
      overrideAccess: true,
      req,
    })
    return { inquiry, jobIds: await queue(inquiry.id), corrected: false }
  })
}

/** A token that lets the sender correct this plan for PLAN_CORRECTION_MINUTES ("Wrong number? Change it"). */
export function planChangeToken(inquiryId: number): string {
  return signValue(
    { id: inquiryId },
    CHANGE_PURPOSE,
    env.PAYLOAD_SECRET,
    PLAN_CORRECTION_MINUTES * 60,
  )
}

/** The plan a change token belongs to, or null when it is forged, made for something else or expired. */
export function readPlanChangeToken(token: string | null | undefined): number | null {
  try {
    const value = verifyValue<{ id?: unknown }>(
      token ?? undefined,
      CHANGE_PURPOSE,
      env.PAYLOAD_SECRET,
    )
    return value && typeof value.id === 'number' && Number.isInteger(value.id) ? value.id : null
  } catch {
    // A body that isn't JSON can only be a forged token.
    return null
  }
}

/**
 * What to show again when a visitor corrects a plan (an Indian number without
 * +91, any other as typed), or null when it can no longer be corrected.
 */
export async function planForCorrection(
  payload: Payload,
  token: string | null | undefined,
  now = new Date(),
): Promise<{ name: string; phone: string; email: string } | null> {
  const id = readPlanChangeToken(token)
  if (id === null) return null
  const inquiry = await payload.findByID({
    collection: 'inquiries',
    id,
    depth: 0,
    overrideAccess: true,
    disableErrors: true,
  })
  if (!inquiry || !canCorrectFinderPlan(inquiry, now)) return null
  const phone = inquiry.phone ?? ''
  return {
    name: inquiry.name,
    phone: /^\+91\d{10}$/.test(phone) ? phone.slice(3) : phone,
    email: inquiry.email ?? '',
  }
}
