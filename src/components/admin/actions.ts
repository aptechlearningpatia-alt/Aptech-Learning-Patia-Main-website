'use server'

import config from '@payload-config'
import { headers } from 'next/headers'
import { type File as PayloadFile, getPayload, type Payload } from 'payload'

import { hasRole } from '@/access/roles'
import { sendSoon } from '@/lib/jobs'
import { isValidRupeeAmount, rupeesToPaise } from '@/lib/money'
import { EnrollmentError } from '@/modules/enrollment/service'
import {
  CareerPrepError,
  careerPrepForLearner,
  type CareerPrepView,
  updateCareerPrep,
} from '@/modules/learning/career-prep'
import type { InstalmentStatus } from '@/modules/enrollment/rules'
import { chooseFeePlan, courseFeeFor, FeeError, setCourseFee } from '@/modules/payments/fee-later'
import {
  moveInstalmentDueDate,
  OFFLINE_METHODS,
  type OfflineMethod,
  PaymentActionError,
  recordOfflineInstalment,
  recordOfflinePayment,
  staffEnroll,
} from '@/modules/payments/offline'
import { changeRequestStatus, staffReply, SupportError } from '@/modules/support/service'
import {
  approveRefund,
  cancelUnpaidEnrollment,
  RefundError,
  refundQuote,
  rejectRefund,
  requestRefund,
  withdrawWithoutRefund,
} from '@/modules/payments/refunds'

/** Outcome shown inline in the admin panel (never a toast). */
export type AdminActionResult =
  | { ok: true; message: string; link?: { label: string; href: string } }
  | { ok: false; error: string }

/** Staff-facing explanations. The admin panel is English-only (Payload's own i18n). */
const ERRORS: Record<string, string> = {
  not_staff: 'Only admins and staff can do this.',
  not_awaiting_payment: 'This enrollment is not waiting for a payment any more. Reload the page.',
  payment_in_progress: 'An online payment for this enrollment is still being processed.',
  full: 'The batch has no free seat for this learner. Raise the capacity first, or refund the money.',
  student_not_found: 'No student account uses that email. Ask the learner to create one first.',
  invalid_input: 'Choose a method, enter a reference and a date that is not in the future.',
  not_refundable: 'Nothing on this enrollment can be refunded.',
  already_requested: 'A refund is already waiting for a decision on this enrollment.',
  not_open: 'This refund has already been decided. Reload the page.',
  amount: 'Enter an amount above zero and no more than what is left to refund.',
  reference_required: 'Enter the bank or UPI reference of the money you paid back.',
  gateway_unavailable: 'This payment can’t be refunded through the gateway. Pay it back offline.',
  reason_required: 'Enter a reason.',
  already_enrolled: 'That learner is already enrolled in this batch.',
  batch_unavailable: 'This batch can’t take enrollments (draft, cancelled or unpublished course).',
  not_student: 'That account is not a student account.',
  discount_not_found: 'That discount code doesn’t exist.',
  file: 'The proof must be a readable image or PDF of at most 10 MB.',
  too_many_pending: 'This learner already has several unpaid enrollments.',
  support_invalid_input: 'Write a message (up to 5,000 characters).',
  support_not_found: 'This request no longer exists. Reload the page.',
  support_closed: 'This request is closed. The learner can open a new one.',
  support_not_allowed: 'Only admins and staff can do this.',
  support_too_many: 'Too many requests.',
  career_not_allowed: 'Only admins, staff and the batch’s mentors can do this.',
  career_not_found: 'This learner is no longer in this batch. Reload the page.',
  instalment_not_owed: 'This instalment is already paid or no longer due. Reload the page.',
  instalment_order: 'Record the earlier unpaid instalment first: instalments are paid in order.',
  due_date: 'Choose a different date from today onwards, at most a year after the batch ends.',
  instalments_unavailable: 'This fee can’t be split into instalments. Choose “Pay in full”.',
  fee_amount: 'Enter the fee in rupees: at least ₹1 and at most ₹10,00,000.',
  fee_wrong_state:
    'The fee can only be set until a plan is chosen, on a confirmed enrollment. Reload the page.',
  fee_not_found: 'This enrollment no longer exists. Reload the page.',
  fee_instalments_unavailable: 'This fee can’t be split into instalments. Choose “Pay in full”.',
  career_invalid_input:
    'Check the fields: counts are whole numbers from 0 to 50, the goal is at least 1 and the note at most 500 characters.',
}

const fail = (code: string): AdminActionResult => ({
  ok: false,
  error: ERRORS[code] ?? 'Something went wrong. Nothing was changed.',
})

async function asStaff(): Promise<{ payload: Payload; staffId: number } | null> {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  return user && hasRole(user, 'admin', 'staff') ? { payload, staffId: user.id as number } : null
}

/** Run a staff action, turning known refusals into messages. */
async function run(
  work: (ctx: { payload: Payload; staffId: number }) => Promise<AdminActionResult>,
): Promise<AdminActionResult> {
  const ctx = await asStaff()
  if (!ctx) return fail('not_staff')
  try {
    return await work(ctx)
  } catch (error) {
    if (
      error instanceof PaymentActionError ||
      error instanceof RefundError ||
      error instanceof EnrollmentError
    )
      return fail(error.code)
    if (error instanceof CareerPrepError) return fail(`career_${error.code}`)
    if (error instanceof FeeError) return fail(`fee_${error.code}`)
    // Payload checks uploaded files by their contents (e.g. a renamed or broken PDF).
    if ((error as Error).name === 'ValidationError') return fail('file')
    throw error
  }
}

const text = (form: FormData, key: string) => String(form.get(key) ?? '').trim()
const id = (form: FormData, key: string) => Number(form.get(key))

async function proofFile(form: FormData): Promise<PayloadFile | undefined | 'invalid'> {
  const file = form.get('proof')
  if (!(file instanceof File) || file.size === 0) return undefined
  if (file.size > 10 * 1024 * 1024) return 'invalid'
  if (!file.type.startsWith('image/') && file.type !== 'application/pdf') return 'invalid'
  return {
    data: Buffer.from(await file.arrayBuffer()),
    mimetype: file.type,
    name: file.name.replace(/[^\w.-]+/g, '-').slice(-100),
    size: file.size,
  }
}

const paymentFields = async (form: FormData) => {
  const method = text(form, 'method') as OfflineMethod
  return {
    method: OFFLINE_METHODS.includes(method) ? method : ('' as OfflineMethod),
    reference: text(form, 'reference'),
    paidOn: text(form, 'paidOn'),
    proof: await proofFile(form),
  }
}

/** Staff received the fee offline for a pending enrollment. */
export async function recordOfflinePaymentAdmin(form: FormData): Promise<AdminActionResult> {
  return run(async ({ payload, staffId }) => {
    const fields = await paymentFields(form)
    if (fields.proof === 'invalid') return fail('file')
    const { payment, jobIds } = await recordOfflinePayment(payload, staffId, {
      ...fields,
      proof: fields.proof,
      enrollmentId: id(form, 'enrollmentId'),
    })
    sendSoon(payload, jobIds)
    return {
      ok: true,
      message: `Payment recorded (receipt ${payment.receiptNumber}). The learner has been emailed.`,
    }
  })
}

/** Enroll an existing student who paid offline. */
export async function staffEnrollAdmin(form: FormData): Promise<AdminActionResult> {
  return run(async ({ payload, staffId }) => {
    const fields = await paymentFields(form)
    if (fields.proof === 'invalid') return fail('file')
    const { enrollment, jobIds } = await staffEnroll(payload, staffId, {
      ...fields,
      proof: fields.proof,
      batchId: id(form, 'batchId'),
      studentEmail: text(form, 'studentEmail'),
      discountCode: text(form, 'discountCode') || undefined,
      paymentPlan: text(form, 'plan') === 'instalments' ? 'instalments' : 'full',
    })
    sendSoon(payload, jobIds)
    return {
      ok: true,
      message: `Enrolled (${enrollment.reference}). The learner has been emailed their receipt.`,
      link: {
        label: 'Open the enrollment',
        href: `/admin/collections/enrollments/${enrollment.id}`,
      },
    }
  })
}

/** Cancel an unpaid enrollment and free its seat. */
export async function cancelUnpaidAdmin(form: FormData): Promise<AdminActionResult> {
  return run(async ({ payload, staffId }) => {
    const { jobIds } = await cancelUnpaidEnrollment(payload, {
      enrollmentId: id(form, 'enrollmentId'),
      actorId: staffId,
    })
    sendSoon(payload, jobIds)
    return { ok: true, message: 'Enrollment cancelled and the seat released.' }
  })
}

/** The policy's suggested refund for a paid enrollment, in paise, to prefill the form. */
export async function refundSuggestionAdmin(
  enrollmentId: number,
): Promise<{ refundablePaise: number; suggestedPaise: number | null; rule: string } | null> {
  const ctx = await asStaff()
  if (!ctx) return null
  const quote = await refundQuote(ctx.payload, enrollmentId)
  return quote
    ? {
        refundablePaise: quote.refundablePaise,
        suggestedPaise: quote.suggestion.amountPaise,
        rule: quote.suggestion.rule,
      }
    : null
}

/** Open a refund request on the learner's behalf (decided separately on the refund). */
export async function startRefundAdmin(form: FormData): Promise<AdminActionResult> {
  return run(async ({ payload, staffId }) => {
    const rupees = Number(text(form, 'amountRupees'))
    if (!isValidRupeeAmount(rupees) || rupees <= 0) return fail('amount')
    const { refund, jobIds } = await requestRefund(payload, {
      enrollmentId: id(form, 'enrollmentId'),
      actorId: staffId,
      reason: text(form, 'reason'),
      amountPaise: rupeesToPaise(rupees),
    })
    sendSoon(payload, jobIds)
    return {
      ok: true,
      message: 'Refund request opened. Approve or reject it on the refund.',
      link: { label: 'Open the refund', href: `/admin/collections/refunds/${refund.id}` },
    }
  })
}

/** Withdraw a paid learner without a refund. */
export async function withdrawAdmin(form: FormData): Promise<AdminActionResult> {
  return run(async ({ payload, staffId }) => {
    const { jobIds } = await withdrawWithoutRefund(payload, staffId, {
      enrollmentId: id(form, 'enrollmentId'),
      reason: text(form, 'reason'),
    })
    sendSoon(payload, jobIds)
    return { ok: true, message: 'Learner withdrawn and the seat released.' }
  })
}

/** What the refund decision form needs to know. */
export async function refundContextAdmin(refundId: number): Promise<{
  status: string
  amountPaise: number
  refundablePaise: number
  gateway: boolean
} | null> {
  const ctx = await asStaff()
  if (!ctx) return null
  const refund = await ctx.payload.findByID({
    collection: 'refunds',
    id: refundId,
    depth: 1,
    overrideAccess: true,
  })
  const payment = typeof refund.payment === 'object' ? refund.payment : null
  if (!payment) return null
  return {
    status: refund.status,
    amountPaise: refund.amountPaise,
    refundablePaise: payment.amountPaise - (payment.refundedPaise ?? 0),
    gateway: payment.method === 'online' && !!payment.providerPaymentId,
  }
}

/** Approve a refund: pay it back through the gateway or record an offline payback. */
export async function approveRefundAdmin(form: FormData): Promise<AdminActionResult> {
  return run(async ({ payload, staffId }) => {
    const rupees = Number(text(form, 'amountRupees'))
    if (!isValidRupeeAmount(rupees) || rupees <= 0) return fail('amount')
    const method = text(form, 'method') === 'gateway' ? 'gateway' : 'offline'
    const { jobIds } = await approveRefund(payload, staffId, {
      refundId: id(form, 'refundId'),
      amountPaise: rupeesToPaise(rupees),
      method,
      reference: text(form, 'reference'),
      note: text(form, 'note'),
    })
    sendSoon(payload, jobIds)
    return { ok: true, message: 'Refund processed. The learner has been emailed.' }
  })
}

/** Reject a refund request; the learner keeps their seat. */
export async function rejectRefundAdmin(form: FormData): Promise<AdminActionResult> {
  return run(async ({ payload, staffId }) => {
    const { jobIds } = await rejectRefund(payload, staffId, {
      refundId: id(form, 'refundId'),
      note: text(form, 'note'),
    })
    sendSoon(payload, jobIds)
    return { ok: true, message: 'Refund rejected. The learner has been emailed the reason.' }
  })
}

/** A support thread for the admin panel, oldest message first. */
export async function supportThreadAdmin(requestId: number): Promise<{
  status: string
  messages: {
    id: number
    author: string
    fromStaff: boolean
    internal: boolean
    body: string
    at: string
  }[]
} | null> {
  const ctx = await asStaff()
  if (!ctx) return null
  const request = await ctx.payload
    .findByID({ collection: 'support-requests', id: requestId, depth: 0, overrideAccess: true })
    .catch(() => null)
  if (!request) return null
  const { docs } = await ctx.payload.find({
    collection: 'support-messages',
    where: { request: { equals: requestId } },
    sort: 'createdAt',
    depth: 0,
    pagination: false,
    overrideAccess: true,
  })
  return {
    status: request.status,
    messages: docs.map((m) => ({
      id: m.id,
      author: m.authorName ?? '',
      fromStaff: !!m.fromStaff,
      internal: !!m.internal,
      body: m.body,
      at: m.createdAt,
    })),
  }
}

/** Reply to the learner (emailed), or add an internal note; optionally mark solved. */
export async function supportReplyAdmin(form: FormData): Promise<AdminActionResult> {
  const ctx = await asStaff()
  if (!ctx) return fail('not_staff')
  const internal = form.get('internal') === 'on'
  try {
    const { jobIds } = await staffReply(ctx.payload, ctx.staffId, {
      requestId: id(form, 'requestId'),
      body: text(form, 'body'),
      internal,
      resolve: form.get('resolve') === 'on',
    })
    sendSoon(ctx.payload, jobIds)
  } catch (error) {
    if (error instanceof SupportError) return fail(`support_${error.code}`)
    throw error
  }
  return {
    ok: true,
    message: internal ? 'Note added (staff only).' : 'Reply sent. The learner has been emailed.',
  }
}

/** Mark a request solved or close it. */
export async function supportStatusAdmin(form: FormData): Promise<AdminActionResult> {
  const ctx = await asStaff()
  if (!ctx) return fail('not_staff')
  const event = text(form, 'event') === 'closed' ? 'closed' : 'resolved'
  try {
    await changeRequestStatus(ctx.payload, ctx.staffId, { requestId: id(form, 'requestId'), event })
  } catch (error) {
    if (error instanceof SupportError) return fail(`support_${error.code}`)
    throw error
  }
  return { ok: true, message: event === 'closed' ? 'Request closed.' : 'Marked as solved.' }
}

/** A learner's career preparation for the panel on one of their enrollments (staff only). */
export async function careerPrepAdmin(
  enrollmentId: number,
): Promise<{ learner: string; items: CareerPrepView[] } | null> {
  const ctx = await asStaff()
  if (!ctx) return null
  const enrollment = await ctx.payload
    .findByID({ collection: 'enrollments', id: enrollmentId, depth: 1, overrideAccess: true })
    .catch(() => null)
  if (!enrollment || !['confirmed', 'completed'].includes(enrollment.status)) return null
  const { batch, student } = enrollment
  if (typeof batch !== 'object' || typeof student !== 'object' || !batch || !student) return null
  const staff = await ctx.payload.findByID({
    collection: 'users',
    id: ctx.staffId,
    depth: 0,
    overrideAccess: true,
  })
  const prep = await careerPrepForLearner(ctx.payload, staff, batch, student.id)
  return prep && { learner: prep.name, items: prep.items }
}

/** Staff update one career preparation item from an enrollment (audited). */
export async function careerPrepUpdateAdmin(form: FormData): Promise<AdminActionResult> {
  return run(async ({ payload, staffId }) => {
    const enrollment = await payload
      .findByID({
        collection: 'enrollments',
        id: id(form, 'enrollmentId'),
        depth: 0,
        overrideAccess: true,
      })
      .catch(() => null)
    if (!enrollment) return fail('career_not_found')
    // Batch and learner come from the enrollment, never from the form.
    const idOf = (v: number | { id: number }) => (typeof v === 'object' ? v.id : v)
    const { changed } = await updateCareerPrep(payload, staffId, {
      batchId: idOf(enrollment.batch),
      learnerId: idOf(enrollment.student),
      item: text(form, 'item'),
      status: text(form, 'status'),
      count: text(form, 'count'),
      goal: text(form, 'goal'),
      note: text(form, 'note'),
    })
    return {
      ok: true,
      message: changed ? 'Saved. The learner sees it on their dashboard.' : 'Nothing changed.',
    }
  })
}

/** One instalment of an enrollment, for the staff panel. */
export type InstalmentRow = {
  id: number
  number: number
  amountPaise: number
  dueOn: string
  status: InstalmentStatus
  paidAt: string | null
  receiptNumber: string | null
  method: string | null
}

/** An enrollment's instalment schedule for its admin panel (staff only). */
export async function instalmentsAdmin(enrollmentId: number): Promise<{
  enrollmentStatus: string
  balanceStatus: string | null
  /** Fee set after a consultation (D115): every part, the first included, is recorded here. */
  feeLater: boolean
  rows: InstalmentRow[]
} | null> {
  const ctx = await asStaff()
  if (!ctx) return null
  const enrollment = await ctx.payload
    .findByID({ collection: 'enrollments', id: enrollmentId, depth: 0, overrideAccess: true })
    .catch(() => null)
  if (!enrollment || (enrollment.paymentPlan !== 'instalments' && !enrollment.feeStatus))
    return null
  const { docs } = await ctx.payload.find({
    collection: 'instalments',
    where: { enrollment: { equals: enrollmentId } },
    sort: 'number',
    depth: 1,
    pagination: false,
    overrideAccess: true,
  })
  return {
    enrollmentStatus: enrollment.status,
    balanceStatus: enrollment.balanceStatus ?? null,
    feeLater: !!enrollment.feeStatus,
    rows: docs.map((part) => {
      const payment = typeof part.payment === 'object' ? part.payment : null
      return {
        id: part.id,
        number: part.number,
        amountPaise: part.amountPaise,
        dueOn: part.dueOn,
        status: part.status,
        paidAt: part.paidAt ?? null,
        receiptNumber: payment?.receiptNumber ?? null,
        method: payment?.method ?? null,
      }
    }),
  }
}

/** Staff received a later instalment offline (audited; the learner gets the receipt). */
export async function recordOfflineInstalmentAdmin(form: FormData): Promise<AdminActionResult> {
  return run(async ({ payload, staffId }) => {
    const fields = await paymentFields(form)
    if (fields.proof === 'invalid') return fail('file')
    const { payment, jobIds } = await recordOfflineInstalment(payload, staffId, {
      ...fields,
      proof: fields.proof,
      instalmentId: id(form, 'instalmentId'),
    })
    sendSoon(payload, jobIds)
    return {
      ok: true,
      message: `Instalment recorded (receipt ${payment.receiptNumber}). The learner has been emailed.`,
    }
  })
}

/** Staff move an unpaid instalment's due date, with a note (audited; the learner is emailed). */
export async function moveDueDateAdmin(form: FormData): Promise<AdminActionResult> {
  return run(async ({ payload, staffId }) => {
    const { jobIds } = await moveInstalmentDueDate(payload, staffId, {
      instalmentId: id(form, 'instalmentId'),
      dueOn: text(form, 'dueOn'),
      note: text(form, 'note'),
    })
    sendSoon(payload, jobIds)
    return { ok: true, message: 'Due date moved. The learner has been emailed the new date.' }
  })
}

/** A fee-later enrollment's fee state for its admin panel (staff only, D115). */
export async function courseFeeAdmin(enrollmentId: number) {
  const ctx = await asStaff()
  if (!ctx) return null
  const staff = await ctx.payload.findByID({
    collection: 'users',
    id: ctx.staffId,
    depth: 0,
    overrideAccess: true,
  })
  return courseFeeFor(ctx.payload, staff, enrollmentId)
}

/** Staff set the learner's fee after their consultation (audited; the learner is emailed). */
export async function setCourseFeeAdmin(form: FormData): Promise<AdminActionResult> {
  return run(async ({ payload, staffId }) => {
    const rupees = Number(text(form, 'feeRupees'))
    if (!isValidRupeeAmount(rupees) || rupees < 1) return fail('fee_amount')
    const { jobIds } = await setCourseFee(payload, staffId, {
      enrollmentId: id(form, 'enrollmentId'),
      feePaise: rupeesToPaise(rupees),
    })
    sendSoon(payload, jobIds)
    return {
      ok: true,
      message: 'Fee saved. The learner has been emailed to choose full or instalments.',
    }
  })
}

/** Staff choose full or instalments for the learner (e.g. told at the office). Audited. */
export async function chooseFeePlanAdmin(form: FormData): Promise<AdminActionResult> {
  return run(async ({ payload, staffId }) => {
    await chooseFeePlan(
      payload,
      { staffId },
      {
        enrollmentId: id(form, 'enrollmentId'),
        plan: text(form, 'plan') === 'instalments' ? 'instalments' : 'full',
      },
    )
    return { ok: true, message: 'Plan saved. Record payments in the Instalments panel below.' }
  })
}
