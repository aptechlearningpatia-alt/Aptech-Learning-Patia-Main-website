import type { Payload } from 'payload'

import { withTransaction } from '@/lib/db'
import type { Inquiry } from '@/payload-types'

import { queueEmail } from '../notifications/queue'
import type {
  CareerRequestType,
  CurrentStatus,
  InquiryType,
  InterviewRound,
  PreferredTime,
  RoadmapInquiryType,
} from './rules'
import type { CLASS_VISIT_TYPE, SEAT_REQUEST_TYPE } from './rules'

type ClassVisitType = typeof CLASS_VISIT_TYPE
type SeatRequestType = typeof SEAT_REQUEST_TYPE

export type NewInquiry = {
  type: InquiryType | CareerRequestType | RoadmapInquiryType | ClassVisitType | SeatRequestType
  name: string
  /** Left out on call, visit and slot forms (D116). */
  email?: string
  phone?: string
  message?: string
  courseId?: number
  batchId?: number
  timezone?: string
  sourcePage?: string
  /** What the caller does now (career-call form). */
  currentStatus?: CurrentStatus
  /** Part of the day they'd like the call, in `timezone` (career-call form). */
  preferredTime?: PreferredTime
  /** The role they're preparing for (Career services requests). */
  targetRole?: string
  /** The round a mock interview should practise. */
  interviewRound?: InterviewRound
  /** A link to the resume to review. */
  resumeUrl?: string
  consentText: string
  ipHash: string
}

/**
 * Save a visitor's inquiry and queue the confirmation (to them) and the
 * alert (to staff) in the same transaction. Returns the inquiry and the ids
 * of the queued email jobs so the caller can send them right away.
 */
export async function createInquiry(
  payload: Payload,
  input: NewInquiry,
  now = new Date(),
): Promise<{ inquiry: Inquiry; jobIds: (number | string)[] }> {
  return withTransaction(payload, async (req) => {
    const inquiry = await payload.create({
      collection: 'inquiries',
      data: {
        type: input.type,
        name: input.name,
        email: input.email,
        phone: input.phone,
        message: input.message,
        course: input.courseId,
        batch: input.batchId,
        timezone: input.timezone,
        sourcePage: input.sourcePage,
        currentStatus: input.currentStatus,
        preferredTime: input.preferredTime,
        targetRole: input.targetRole,
        interviewRound: input.interviewRound,
        resumeUrl: input.resumeUrl,
        consentAt: now.toISOString(),
        consentText: input.consentText,
        ipHash: input.ipHash,
        stage: 'new',
      },
      overrideAccess: true,
      req,
    })
    const jobIds = [
      await queueEmail(req, 'inquiry.received', inquiry.id),
      await queueEmail(req, 'inquiry.staffAlert', inquiry.id),
    ]
    return { inquiry, jobIds }
  })
}
