import config from '@payload-config'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { RefundRequestForm } from '@/components/forms/refund-request-form'
import { PageHero, PLAIN_WRAP } from '@/components/site/page-hero'
import { createFormat } from '@/i18n/format'
import { requireUser } from '@/modules/accounts/current-user'
import { refundQuote } from '@/modules/payments/refunds'
import { checkoutStatusPath, getCheckoutStatus } from '@/modules/payments/service'

type Props = PageProps<'/checkout/[reference]/cancel'>

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('cancelEnrollment'), robots: { index: false } }
}

/**
 * Cancel a paid enrolment (Enrol board's card look): what the refund policy
 * gives back today, and a reason.
 */
export default async function CancelEnrollmentPage({ params }: Props) {
  const { reference } = await params
  const statusPath = checkoutStatusPath(reference)
  const user = await requireUser(`${statusPath}/cancel`)
  const payload = await getPayload({ config })
  const status = await getCheckoutStatus(payload, user, reference)
  if (!status) notFound()
  if (status.state !== 'confirmed') redirect(statusPath)
  const quote = await refundQuote(payload, status.enrollment.id)
  if (!quote) redirect(statusPath)

  const [t, locale] = await Promise.all([getTranslations('checkout.cancel'), getLocale()])
  const format = createFormat(locale)
  const { suggestion } = quote

  return (
    <div className={PLAIN_WRAP}>
      <PageHero
        id="cancel-title"
        size="compact"
        crumbs={[{ label: t('back'), href: statusPath }, { label: t('title') }]}
        crumbsLabel={t('breadcrumb')}
        label={t('label')}
        title={t('title')}
        lede={<p>{t('lede', { course: status.course.title, code: status.batch.code })}</p>}
      />
      <div className="container-page">
        <section
          aria-label={t('formLabel')}
          className="flex max-w-[48rem] flex-col gap-6 rounded-2xl border border-rule bg-paper-raised p-[clamp(1.375rem,3vw,2.25rem)]"
        >
          <p className="rounded-xl bg-saffron-wash p-5 font-display text-[clamp(1.25rem,2.2vw,1.625rem)] leading-[1.2] font-bold tracking-[-0.02em]">
            {suggestion.rule === 'review'
              ? t('review')
              : t(suggestion.rule, { amount: format.money(suggestion.amountPaise) })}
          </p>
          <p className="leading-[1.6] text-ink-soft">
            {t.rich('policy', {
              link: (chunks) => (
                <Link href="/refund-policy" className="font-bold text-ink underline">
                  {chunks}
                </Link>
              ),
            })}
          </p>
          <RefundRequestForm reference={reference} />
        </section>
      </div>
    </div>
  )
}
