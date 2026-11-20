'use server'

import config from '@payload-config'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { createFormat } from '@/i18n/format'
import { recordAttempt, tooManyAttempts } from '@/lib/attempts'
import { sendSoon } from '@/lib/jobs'
import { getCurrentUser } from '@/modules/accounts/current-user'
import { track } from '@/modules/analytics/track'
import {
  enrolPath,
  enrolStepBase,
  enrolStepPath,
  programmeHref,
} from '@/modules/catalog/programmes'
import { ONLINE_ENROLMENT_OPEN } from '@/modules/enrollment/rules'
import { getCourseBySlug, getEnrolBatch } from '@/modules/catalog/queries'
import { enrolDetailsSchema, enrolTargetSchema } from '@/modules/enrollment/forms'
import type { PaymentPlan } from '@/modules/enrollment/rules'
import { EnrollmentError, previewQuote } from '@/modules/enrollment/service'
import { chooseFeePlan, FeeError } from '@/modules/payments/fee-later'
import { InstalmentPayError, instalmentsPath, payInstalment } from '@/modules/payments/instalments'
import { PaymentActionError, requestOfflinePayment } from '@/modules/payments/offline'
import { paymentProvider } from '@/modules/payments/provider'
import { cancelUnpaidEnrollment, RefundError, requestRefund } from '@/modules/payments/refunds'
import { type QuoteView, toQuoteView } from '@/modules/payments/quote-view'
import {
  beginCheckout,
  checkoutStatusPath,
  currentEnrollmentFor,
  getCheckoutStatus,
  payForEnrollment,
  PaymentsUnavailableError,
} from '@/modules/payments/service'

type CheckoutResult = {
  status: 'ready' | 'error'
  quote: QuoteView
  values: { code: string; consent: string; plan: PaymentPlan }
  fieldErrors: Partial<Record<string, string>>
  formError?: string
  /** The batch can't be joined any more: offer the waitlist instead. */
  blocked?: boolean
  notice?: string
}

export type CheckoutFormState = { status: 'idle' } | CheckoutResult

/** Failed discount-code checks allowed per learner in the window, so codes can't be guessed. */
const CODE_ATTEMPTS = 10
const CODE_WINDOW_MS = 15 * 60_000

const DISCOUNT_ERRORS = new Set<string>([
  'discount_not_found',
  'inactive',
  'not_started',
  'expired',
  'used_up',
  'already_used',
  'not_for_this_course',
  'below_minimum',
])

export type EnrolDetailsState =
  | { status: 'idle' }
  | {
      status: 'error'
      formError: string
      fieldErrors: Partial<Record<'name' | 'phone', string>>
      values: { name: string; phone: string }
    }

/**
 * Step 2 of enrolling (M25): save the learner's name and phone to their
 * account, then go to payment. The email is never read from the form.
 */
export async function saveEnrolDetailsAction(
  _prev: EnrolDetailsState,
  form: FormData,
): Promise<EnrolDetailsState> {
  const target = enrolTargetSchema.safeParse({ slug: form.get('slug'), batch: form.get('batch') })
  if (!target.success) redirect('/')
  const { slug, batch } = target.data
  if (!ONLINE_ENROLMENT_OPEN) redirect(programmeHref(slug))
  const detailsPath = enrolStepPath(slug, batch, 'details')
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(detailsPath)}`)
  if (user.role !== 'student') redirect(detailsPath)

  const values = {
    name: String(form.get('name') ?? '').trim(),
    phone: String(form.get('phone') ?? '').trim(),
  }
  const parsed = enrolDetailsSchema.safeParse(values)
  if (!parsed.success) {
    const t = await getTranslations('enrol.details.errors')
    const fieldErrors: Partial<Record<'name' | 'phone', string>> = {}
    for (const issue of parsed.error.issues) {
      const field = issue.path[0]
      if ((field === 'name' || field === 'phone') && !fieldErrors[field])
        fieldErrors[field] = t(issue.message as 'nameRequired')
    }
    return { status: 'error', formError: t('fixBelow'), fieldErrors, values }
  }

  const { name, phone } = parsed.data
  if (name !== user.name || phone !== (user.phone ?? '')) {
    const payload = await getPayload({ config })
    // The account's own contact details (not a role change): no audit entry.
    await payload.update({
      collection: 'users',
      id: user.id,
      data: { name, phone },
      user,
      overrideAccess: false,
    })
  }
  redirect(enrolStepPath(slug, batch, 'payment'))
}

/**
 * Step 3 of enrolling (M25): "apply" or "remove" a discount code (price
 * preview only), or "pay": record consent, reserve the seat and go to the
 * payment page — or "offline": hold the seat while the learner pays offline.
 * The batch comes from the course slug and batch code with access control,
 * and is priced here on the server, never from the page (F14).
 */
export async function checkoutAction(
  _prev: CheckoutFormState,
  form: FormData,
): Promise<CheckoutFormState> {
  const target = enrolTargetSchema.safeParse({ slug: form.get('slug'), batch: form.get('batch') })
  if (!target.success) redirect('/')
  const { slug, batch: code } = target.data
  if (!ONLINE_ENROLMENT_OPEN) redirect(programmeHref(slug))
  const returnPath = enrolStepPath(slug, code, 'payment')
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(returnPath)}`)

  const course = await getCourseBySlug(slug)
  const enrolBatch = course ? await getEnrolBatch(course, code) : null
  // A refusal: nothing is created.
  if (!enrolBatch) redirect(course ? enrolPath(slug, code) : '/')
  const batchId = enrolBatch.id

  const [t, locale] = await Promise.all([getTranslations('checkout'), getLocale()])
  const format = createFormat(locale)
  const payload = await getPayload({ config })
  const intent = String(form.get('intent') ?? 'pay')
  // Pay in full unless the learner chose instalments (M26, D91); the schedule is worked out on the server.
  const paymentPlan: PaymentPlan = form.get('plan') === 'instalments' ? 'instalments' : 'full'
  const values = {
    code: intent === 'remove' ? '' : String(form.get('code') ?? '').trim(),
    consent: form.get('consent') === 'on' ? 'on' : '',
    plan: paymentPlan,
  }
  // The instalment preview beside each price follows the batch's dates (D91).
  const dates = { startDate: enrolBatch.startDate, endDate: enrolBatch.endDate }
  const fieldErrors: Partial<Record<string, string>> = {}

  let quote: QuoteView
  const guessKey = `discount:${user.id}`
  // Resuming a checkout that still holds its seat: its price was fixed when it started.
  const open = await currentEnrollmentFor(payload, user, batchId)
  const resuming =
    open?.status === 'pending_payment' &&
    !!open.holdExpiresAt &&
    new Date(open.holdExpiresAt) > new Date()
  if (resuming) {
    values.code = open.discountCode ?? ''
    quote = toQuoteView(
      {
        basePaise: open.basePaise,
        discountPaise: open.discountPaise,
        totalPaise: open.totalPaise,
        discountCode: open.discountCode ?? null,
      },
      format,
      dates,
    )
  } else if (values.code && tooManyAttempts(guessKey, CODE_ATTEMPTS, CODE_WINDOW_MS)) {
    fieldErrors.code = t('errors.tooManyCodes')
    quote = toQuoteView(await previewQuote(payload, { userId: user.id, batchId }), format, dates)
  } else {
    try {
      quote = toQuoteView(
        await previewQuote(payload, { userId: user.id, batchId, discountCode: values.code }),
        format,
        dates,
      )
    } catch (error) {
      if (!(error instanceof EnrollmentError)) throw error
      if (DISCOUNT_ERRORS.has(error.code)) recordAttempt(guessKey)
      fieldErrors.code = t(`errors.${error.code}`)
      quote = toQuoteView(await previewQuote(payload, { userId: user.id, batchId }), format, dates)
    }
  }
  const state = (
    extra: Pick<CheckoutResult, 'formError' | 'blocked' | 'notice'> = {},
  ): CheckoutResult => ({
    status: Object.keys(fieldErrors).length || extra.formError ? 'error' : 'ready',
    quote,
    values,
    fieldErrors,
    ...extra,
  })

  if (intent === 'apply' || intent === 'remove') {
    return state({
      notice: !fieldErrors.code && quote.code ? t('codeApplied', { code: quote.code }) : undefined,
    })
  }

  // The phone is asked on the details step; a learner who skipped it goes back there.
  if (!user.phone) return state({ formError: t('errors.phoneMissing') })
  if (!values.consent) fieldErrors.consent = t('errors.consent')
  if (Object.keys(fieldErrors).length) return state({ formError: t('errors.fixBelow') })

  const startedPath = enrolStepBase(slug, 'payment')
  let destination: string
  try {
    if (intent === 'offline') {
      const { enrollment, jobIds } = await requestOfflinePayment(payload, {
        userId: user.id,
        batchId,
        discountCode: values.code || undefined,
        consentText: t('consentRecord'),
        paymentPlan,
      })
      sendSoon(payload, jobIds)
      if (jobIds.length) {
        const courseId =
          typeof enrollment.course === 'object' ? enrollment.course.id : enrollment.course
        after(() => track(payload, 'enroll_started', { path: startedPath, courseId }))
      }
      destination = checkoutStatusPath(enrollment.reference!)
    } else {
      const step = await beginCheckout(payload, {
        userId: user.id,
        batchId,
        discountCode: values.code || undefined,
        consentText: t('consentRecord'),
        paymentPlan,
      })
      if (step.next === 'status') sendSoon(payload, step.jobIds)
      const courseId =
        typeof step.enrollment.course === 'object'
          ? step.enrollment.course.id
          : step.enrollment.course
      if (!step.resumed)
        after(() => track(payload, 'enroll_started', { path: startedPath, courseId }))
      destination = step.next === 'pay' ? step.url : checkoutStatusPath(step.enrollment.reference!)
    }
  } catch (error) {
    if (error instanceof PaymentsUnavailableError)
      return state({ formError: t('errors.paymentsUnavailable') })
    if (error instanceof PaymentActionError)
      return state({ formError: t('errors.payment_in_progress') })
    if (!(error instanceof EnrollmentError)) throw error
    if (DISCOUNT_ERRORS.has(error.code)) {
      fieldErrors.code = t(`errors.${error.code}`)
      return state({ formError: t('errors.fixBelow') })
    }
    return state({
      formError: t(`errors.${error.code}`),
      blocked: error.code === 'full' || error.code === 'batch_unavailable',
    })
  }
  redirect(destination)
}

/** Pay again after a failed or abandoned attempt, while the seat is still held. */
export async function retryPaymentAction(form: FormData): Promise<void> {
  const reference = String(form.get('reference') ?? '')
  const path = checkoutStatusPath(reference)
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(path)}`)
  const payload = await getPayload({ config })
  const status = await getCheckoutStatus(payload, user, reference)
  const provider = paymentProvider()
  if (!status || !provider || !['failed', 'awaiting_payment'].includes(status.state)) redirect(path)
  const step = await payForEnrollment(payload, provider, status.enrollment.id, user.id)
  if (step.next === 'status') sendSoon(payload, step.jobIds)
  redirect(step.next === 'pay' ? step.url : path)
}

/** Cancel an enrollment that hasn't been paid for yet; frees the seat. */
export async function cancelEnrollmentAction(form: FormData): Promise<void> {
  const reference = String(form.get('reference') ?? '')
  const path = checkoutStatusPath(reference)
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(path)}`)
  const payload = await getPayload({ config })
  const status = await getCheckoutStatus(payload, user, reference)
  if (status) {
    try {
      await cancelUnpaidEnrollment(payload, {
        enrollmentId: status.enrollment.id,
        actorId: user.id,
      })
    } catch (error) {
      // A payment arrived meanwhile: the status page shows what happened.
      if (!(error instanceof PaymentActionError)) throw error
    }
  }
  redirect(path)
}

export type RefundFormState =
  | { status: 'idle' }
  | { status: 'error'; formError: string; reason: string; reasonError?: string }

/** The learner asks to cancel a paid enrollment and get money back under the refund policy. */
export async function requestRefundAction(
  _prev: RefundFormState,
  form: FormData,
): Promise<RefundFormState> {
  const reference = String(form.get('reference') ?? '')
  const path = checkoutStatusPath(reference)
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(path)}`)
  const t = await getTranslations('checkout.cancel')
  const reason = String(form.get('reason') ?? '').trim()
  if (!reason)
    return {
      status: 'error',
      formError: t('errors.fixBelow'),
      reason,
      reasonError: t('errors.reason'),
    }
  if (reason.length > 2000)
    return {
      status: 'error',
      formError: t('errors.fixBelow'),
      reason,
      reasonError: t('errors.tooLong'),
    }
  const payload = await getPayload({ config })
  const status = await getCheckoutStatus(payload, user, reference)
  if (!status) redirect(path)
  try {
    const { jobIds } = await requestRefund(payload, {
      enrollmentId: status.enrollment.id,
      actorId: user.id,
      reason,
    })
    sendSoon(payload, jobIds)
  } catch (error) {
    if (!(error instanceof RefundError)) throw error
    return { status: 'error', formError: t(`errors.${error.code}`), reason }
  }
  redirect(path)
}

/**
 * Pay the next instalment of a confirmed enrolment online (M26, D91), on its
 * due date or early: on to the gateway, or back to the instalments page when
 * it is already paid or a payment for it is being confirmed.
 */
export async function payInstalmentAction(form: FormData): Promise<void> {
  const reference = String(form.get('reference') ?? '')
  const number = Number(form.get('instalment'))
  const path = instalmentsPath(reference)
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(path)}`)
  const provider = paymentProvider()
  if (!/^LH-\d{4}-\d{6}$/.test(reference) || !Number.isInteger(number) || !provider) redirect(path)
  const payload = await getPayload({ config })
  let destination = path
  try {
    const step = await payInstalment(payload, provider, { reference, number, userId: user.id })
    if (step.next === 'pay') destination = step.url
  } catch (error) {
    if (!(error instanceof InstalmentPayError)) throw error
  }
  redirect(destination)
}

/**
 * The learner chooses to pay the fee set after their consultation in full or
 * in instalments (D115). Payments are made at the office; back to the
 * instalments card, which now lists what is due when.
 */
export async function chooseFeePlanAction(form: FormData): Promise<void> {
  const reference = String(form.get('reference') ?? '')
  const enrollmentId = Number(form.get('enrollment'))
  const plan: PaymentPlan = form.get('plan') === 'instalments' ? 'instalments' : 'full'
  const path = instalmentsPath(reference)
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(path)}`)
  if (!/^LH-\d{4}-\d{6}$/.test(reference) || !Number.isInteger(enrollmentId)) redirect(path)
  const payload = await getPayload({ config })
  try {
    await chooseFeePlan(payload, { userId: user.id }, { enrollmentId, plan })
  } catch (error) {
    // Chosen already (a second click) or no longer open: the dashboard shows where it stands.
    if (!(error instanceof FeeError)) throw error
  }
  redirect(path)
}
