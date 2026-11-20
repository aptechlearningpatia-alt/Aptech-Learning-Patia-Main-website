import config from '@payload-config'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { createFormat } from '@/i18n/format'
import { courseOfferPrice } from '@/modules/payments/intro-offer'
import { offerMoney } from '@/modules/payments/offer-money'
import { getSiteSettings } from '@/modules/catalog/queries'
import { DetailsForm } from '@/components/enrol/details-form'
import { ENROL_TITLE, EnrolCard, EnrolLayout } from '@/components/enrol/shell'
import { EnrolSummary } from '@/components/enrol/summary'
import { EnrolUnavailable } from '@/components/enrol/unavailable'
import { notFoundMetadata } from '@/i18n/metadata'
import { getCurrentUser } from '@/modules/accounts/current-user'
import { enrolDonePath } from '@/modules/catalog/programmes'
import { getCourseBySlug } from '@/modules/catalog/queries'
import { currentEnrollmentFor } from '@/modules/payments/service'

import { loadEnrolStep, summaryOf, unavailableReason } from '../load-step'

type Props = PageProps<'/enrol/[slug]/details'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const course = await getCourseBySlug(slug)
  if (!course) return notFoundMetadata()
  const t = await getTranslations('meta')
  return { title: t('enrolDetails', { course: course.title }), robots: { index: false } }
}

/**
 * Step 2 of enrolling (M25): the learner's details. Signed-in students only —
 * visitors log in (or sign up) and come back here with the same plan. A batch
 * that can't be joined says why; an enrolment already confirmed goes to its
 * own page.
 */
export default async function EnrolDetailsPage({ params, searchParams }: Props) {
  const { slug } = await params
  const step = await loadEnrolStep(slug, await searchParams, 'details')
  const user = await getCurrentUser()
  let resuming = false
  if (user?.role === 'student') {
    const payload = await getPayload({ config })
    const existing = await currentEnrollmentFor(payload, user, step.batch.id)
    if (existing && existing.status !== 'pending_payment')
      redirect(enrolDonePath(existing.reference!))
    resuming = !!existing?.holdExpiresAt && new Date(existing.holdExpiresAt) > new Date()
  }
  const blocked = resuming ? null : unavailableReason(step.batch.status)
  if (!blocked && !user) redirect(`/login?next=${encodeURIComponent(step.path)}`)
  const reason = blocked ?? (user && user.role !== 'student' ? 'staff' : null)
  const t = await getTranslations('enrol')
  const offerPrice = courseOfferPrice(await getSiteSettings())
  const money =
    offerPrice === null
      ? {
          fee: step.batch.fee,
          discount: null,
          due: { kind: 'dueToday' as const, amount: step.batch.fee },
        }
      : offerMoney(createFormat('en').money(offerPrice * 100), t('offerName'))

  return (
    <EnrolLayout step="details">
      <EnrolCard tone={step.tone}>
        {reason || !user ? (
          <EnrolUnavailable
            reason={reason ?? 'staff'}
            slug={slug}
            code={step.batch.code}
            course={step.course}
            backHref={step.backHref}
          />
        ) : (
          <>
            <h1 id="enrol-title" className={ENROL_TITLE}>
              {t('details.title')}
            </h1>
            <p className="text-[0.9375rem] text-ink-soft">{t('details.lede')}</p>
            <DetailsForm
              slug={slug}
              code={step.batch.code}
              backHref={step.backHref}
              values={{ name: user.name, email: user.email, phone: user.phone ?? '' }}
            />
          </>
        )}
      </EnrolCard>
      <EnrolSummary {...summaryOf(step)} money={money} />
    </EnrolLayout>
  )
}
