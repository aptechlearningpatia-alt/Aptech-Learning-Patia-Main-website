import config from '@payload-config'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { courseOfferPrice } from '@/modules/payments/intro-offer'
import { offerMoney } from '@/modules/payments/offer-money'
import { getSiteSettings } from '@/modules/catalog/queries'
import { PaymentForm } from '@/components/enrol/payment-form'
import { EnrolCard, EnrolLayout } from '@/components/enrol/shell'
import { EnrolSummary } from '@/components/enrol/summary'
import { EnrolUnavailable } from '@/components/enrol/unavailable'
import { createFormat } from '@/i18n/format'
import { notFoundMetadata } from '@/i18n/metadata'
import { getCurrentUser } from '@/modules/accounts/current-user'
import { enrolDonePath, enrolStepPath } from '@/modules/catalog/programmes'
import { getCourseBySlug } from '@/modules/catalog/queries'
import { OFFLINE_HOLD_HOURS, SEAT_HOLD_MINUTES } from '@/modules/enrollment/rules'
import { previewQuote } from '@/modules/enrollment/service'
import { toQuoteView } from '@/modules/payments/quote-view'
import { currentEnrollmentFor } from '@/modules/payments/service'

import { loadEnrolStep, summaryOf, unavailableReason } from '../load-step'

type Props = PageProps<'/enrol/[slug]/payment'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const course = await getCourseBySlug(slug)
  if (!course) return notFoundMetadata()
  const t = await getTranslations('meta')
  return { title: t('enrolPayment', { course: course.title }), robots: { index: false } }
}

/**
 * Step 3 of enrolling (M25): pay in full or in instalments (M26, D91), with a
 * discount code and the terms, then the payment page — or pay offline. The
 * price and the instalment schedule come from the batch on the server; a
 * checkout resumed within its seat hold keeps the price (and preselects the
 * plan) it started with.
 */
export default async function EnrolPaymentPage({ params, searchParams }: Props) {
  const { slug } = await params
  const step = await loadEnrolStep(slug, await searchParams, 'payment')
  const user = await getCurrentUser()
  const payload = await getPayload({ config })
  const existing =
    user?.role === 'student' ? await currentEnrollmentFor(payload, user, step.batch.id) : null
  if (existing && existing.status !== 'pending_payment')
    redirect(enrolDonePath(existing.reference!))
  const resuming = !!existing?.holdExpiresAt && new Date(existing.holdExpiresAt) > new Date()
  const blocked = resuming ? null : unavailableReason(step.batch.status)
  const [offerPrice, t] = [
    courseOfferPrice(await getSiteSettings()),
    await getTranslations('enrol'),
  ]

  if (blocked) {
    return (
      <EnrolLayout step="payment">
        <EnrolCard tone={step.tone}>
          <EnrolUnavailable
            reason={blocked}
            slug={slug}
            code={step.batch.code}
            course={step.course}
            backHref={step.backHref}
          />
        </EnrolCard>
        <EnrolSummary
          {...summaryOf(step)}
          money={
            offerPrice === null
              ? {
                  fee: step.batch.fee,
                  discount: null,
                  due: { kind: 'dueToday', amount: step.batch.fee },
                }
              : offerMoney(createFormat('en').money(offerPrice * 100), t('offerName'))
          }
        />
      </EnrolLayout>
    )
  }
  if (!user) redirect(`/login?next=${encodeURIComponent(step.path)}`)
  const details = enrolStepPath(slug, step.batch.code, 'details')
  if (user.role !== 'student' || !user.phone) redirect(details)

  const format = createFormat(await getLocale())
  const initialQuote = toQuoteView(
    resuming && existing
      ? {
          basePaise: existing.basePaise,
          discountPaise: existing.discountPaise,
          totalPaise: existing.totalPaise,
          discountCode: existing.discountCode ?? null,
        }
      : await previewQuote(payload, { userId: user.id, batchId: step.batch.id }),
    format,
    step.batch,
  )

  return (
    <EnrolLayout step="payment">
      <PaymentForm
        slug={slug}
        code={step.batch.code}
        backHref={step.backHref}
        initialQuote={initialQuote}
        resuming={resuming}
        initialPlan={existing?.paymentPlan === 'instalments' ? 'instalments' : 'full'}
        holdMinutes={SEAT_HOLD_MINUTES}
        offlineHoldHours={OFFLINE_HOLD_HOURS}
        summary={summaryOf(step)}
      />
    </EnrolLayout>
  )
}
